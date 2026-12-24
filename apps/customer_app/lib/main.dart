import 'package:flutter/material.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'screens/customer_login_screen.dart';
import 'services/customer_profile_service.dart';
import 'services/fare_config_service.dart';
import 'services/fare_quote_service.dart';
import 'services/ride_booking_service.dart';
import 'services/push_notification_service.dart';
import 'dart:async';
import 'screens/location_picker_screen.dart';
import 'screens/customer_my_rides_screen.dart';
import 'screens/customer_notification_centre.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    await Firebase.initializeApp();
    runApp(const KokanRidesCustomerApp());
  } catch (error) {
    runApp(CustomerFirebaseSetupError(error: error.toString()));
  }
}

const emerald = Color(0xFF079957);
const ink = Color(0xFF111D19);

class KokanRidesCustomerApp extends StatelessWidget {
  const KokanRidesCustomerApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    title: 'Kokan Rides',
    theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: emerald), scaffoldBackgroundColor: const Color(0xFFF6F8F6), useMaterial3: true, fontFamily: 'Roboto'),
    home: const CustomerAuthGate(),
  );
}

class CustomerFirebaseSetupError extends StatelessWidget {
  const CustomerFirebaseSetupError({super.key, required this.error});
  final String error;
  @override
  Widget build(BuildContext context) => MaterialApp(home: Scaffold(
    body: SafeArea(child: Center(child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        const Icon(Icons.cloud_off, size: 44, color: Colors.orange),
        const SizedBox(height: 14),
        const Text('Firebase setup required', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        const Text('Add google-services.json and complete native Firebase Android/iOS setup before using OTP login.', textAlign: TextAlign.center),
        const SizedBox(height: 10),
        Text(error, style: const TextStyle(fontSize: 10, color: Colors.grey), textAlign: TextAlign.center),
      ]),
    ))),
  ));
}

class CustomerAuthGate extends StatelessWidget {
  const CustomerAuthGate({super.key});
  @override
  Widget build(BuildContext context) => StreamBuilder<User?>(
    stream: FirebaseAuth.instance.authStateChanges(),
    builder: (context, auth) {
      if (auth.connectionState == ConnectionState.waiting) {
        return const _CustomerMessage(title: 'Checking your session…');
      }
      if (auth.data == null) return const CustomerLoginScreen();
      return _CustomerProfileGate(key: ValueKey(auth.data!.uid));
    },
  );
}

class _CustomerProfileGate extends StatefulWidget {
  const _CustomerProfileGate({super.key});
  @override
  State<_CustomerProfileGate> createState() => _CustomerProfileGateState();
}

class _CustomerProfileGateState extends State<_CustomerProfileGate> {
  late Future<void> _profile;
  @override
  void initState() {
    super.initState();
    _profile = CustomerProfileService().ensureProfile();
  }
  void _retry() => setState(() { _profile = CustomerProfileService().ensureProfile(); });

  @override
  Widget build(BuildContext context) => FutureBuilder<void>(
    future: _profile,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const _CustomerMessage(title: 'Securing your customer account…');
      }
      if (snapshot.hasError) {
        return _CustomerMessage(
          title: 'Account setup could not be completed',
          message: snapshot.error.toString(),
          actionLabel: 'Retry',
          onAction: _retry,
          onSignOut: () => FirebaseAuth.instance.signOut(),
        );
      }
      return const CustomerHome();
    },
  );
}

class _CustomerMessage extends StatelessWidget {
  const _CustomerMessage({required this.title, this.message, this.actionLabel, this.onAction, this.onSignOut});
  final String title;
  final String? message;
  final String? actionLabel;
  final VoidCallback? onAction;
  final VoidCallback? onSignOut;
  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(child: Center(child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        const CircleAvatar(radius: 27, backgroundColor: Color(0xFFE7F5EC), child: Icon(Icons.verified_user_outlined, color: emerald, size: 29)),
        const SizedBox(height: 16),
        Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: ink)),
        if (message != null) ...[const SizedBox(height: 8), Text(message!, textAlign: TextAlign.center)],
        if (onAction != null && actionLabel != null) ...[const SizedBox(height: 16), FilledButton(onPressed: onAction, child: Text(actionLabel!))],
        if (onSignOut != null) TextButton(onPressed: onSignOut, child: const Text('Sign out')),
      ]),
    ))),
  );
}

class CustomerHome extends StatefulWidget {
  const CustomerHome({super.key});
  @override
  State<CustomerHome> createState() => _CustomerHomeState();
}

class _CustomerHomeState extends State<CustomerHome> {
  int tab = 0;
  int selectedRide = 0;
  final _pickup = TextEditingController();
  final _drop = TextEditingController();
  late Future<Map<String, RideFareConfig>> _fareConfigs;
  PickedRideLocation? _pickupPoint;
  PickedRideLocation? _dropPoint;
  bool _quoting = false;
  StreamSubscription? _pushSubscription;
  bool _scheduledBooking = false;
  DateTime? _scheduledAt;

  Future<void> _chooseSchedule() async {
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: now.add(const Duration(hours: 1)),
      firstDate: now,
      lastDate: now.add(const Duration(days: 30)),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(now.add(const Duration(hours: 1))));
    if (time == null || !mounted) return;
    final selected = DateTime(date.year, date.month, date.day, time.hour, time.minute);
    if (selected.isBefore(DateTime.now().add(const Duration(minutes: 30)))) {
      _message('Please schedule at least 30 minutes in advance.');
      return;
    }
    setState(() => _scheduledAt = selected);
  }

  @override
  void initState() {
    super.initState();
    _fareConfigs = FareConfigService().loadPublished();
    _setupPush();
  }

  Future<void> _setupPush() async {
    try {
      final push = KokanPushService();
      await push.register();
      _pushSubscription = push.foregroundMessages.listen((message) {
        if (!mounted) return;
        final title = message.notification?.title ?? 'Kokan Rides update';
        final body = message.notification?.body ?? 'Your ride status has been updated.';
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$title: $body')));
      });
    } catch (_) {
      // Push registration is optional; booking must remain usable if permission is denied.
    }
  }

  @override
  void dispose() {
    _pushSubscription?.cancel();
    _pickup.dispose();
    _drop.dispose();
    super.dispose();
  }

  Future<void> _chooseLocation({required bool isPickup}) async {
    final result = await Navigator.of(context).push<PickedRideLocation>(
      MaterialPageRoute(builder: (_) => LocationPickerScreen(
        title: isPickup ? 'Choose pickup' : 'Choose destination',
      )),
    );
    if (result == null || !mounted) return;
    setState(() {
      if (isPickup) {
        _pickupPoint = result;
        _pickup.text = result.displayName;
      } else {
        _dropPoint = result;
        _drop.text = result.displayName;
      }
    });
  }

  Future<void> _searchRide() async {
    if (_pickupPoint == null || _dropPoint == null) {
      _message('Please select pickup and drop points on the map.');
      return;
    }
    if (_quoting) return;
    if (_scheduledBooking && _scheduledAt == null) {
      _message('Please choose your scheduled pickup date and time.');
      return;
    }
    setState(() => _quoting = true);
    try {
      final category = ['bike', 'auto', 'eco'][selectedRide];
      final quote = await FareQuoteService().createQuote(
        category: category,
        pickup: RidePoint(latitude: _pickupPoint!.latitude, longitude: _pickupPoint!.longitude),
        drop: RidePoint(latitude: _dropPoint!.latitude, longitude: _dropPoint!.longitude),
      );
      if (!mounted) return;
      showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Estimated ride fare'),
          content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('₹${quote.fare}', style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w900, color: emerald)),
            const SizedBox(height: 8),
            Text('Distance: ${(quote.distanceMeters / 1000).toStringAsFixed(1)} km'),
            Text('Estimated time: ${(quote.durationSeconds / 60).ceil()} min'),
            const SizedBox(height: 8),
            const Text('Indicative quote only. Booking is not created.', style: TextStyle(fontSize: 11, color: Colors.black54)),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Close')),
            FilledButton(
              onPressed: quote.isExpired ? null : () async {
                Navigator.pop(dialogContext);
                try {
                  final booking = await RideBookingService().createFromQuote(
                    quote.quoteId,
                    bookingType: _scheduledBooking ? 'scheduled' : 'now',
                    scheduledAt: _scheduledBooking ? _scheduledAt : null,
                  );
                  if (mounted) {
                    setState(() => tab = 1);
                    _message(_scheduledBooking
                      ? 'Ride scheduled. Reference: ${booking.rideId}'
                      : 'Ride request created. Reference: ${booking.rideId}');
                  }
                } catch (error) {
                  if (mounted) _message('Booking could not be created: ${error.toString()}');
                }
              },
              child: const Text('Confirm ride request'),
            ),
          ],
        ),
      );
    } catch (error) {
      if (mounted) _message('Fare quote unavailable: ${error.toString()}');
    } finally {
      if (mounted) setState(() => _quoting = false);
    }
  }
  final rides = const [
    Ride('Bike', 'Two-wheeler', 'Fare varies by route', Icons.two_wheeler, '1'),
    Ride('Auto', 'Passenger auto', 'Fare varies by route', Icons.electric_rickshaw, '3'),
    Ride('Eco', 'Electric passenger vehicles', 'Electric vehicle options', Icons.eco, 'As per vehicle'),
  ];

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(backgroundColor: Colors.white, surfaceTintColor: Colors.white, titleSpacing: 16, title: Row(children: [
      Container(width: 38,height: 38,decoration: BoxDecoration(color: ink,borderRadius: BorderRadius.circular(11)),child: const Center(child: Text('KR',style: TextStyle(color: Colors.white,fontWeight: FontWeight.w900)))),
      const SizedBox(width: 10), const Column(crossAxisAlignment: CrossAxisAlignment.start,children: [Text('Kokan Rides',style: TextStyle(fontWeight: FontWeight.w800,fontSize: 17)),Text('Your Ride, Your Kokan',style: TextStyle(fontSize: 10,color: Colors.grey))])
    ]), actions: [IconButton(onPressed: () async { final rideId = await Navigator.of(context).push<String>(MaterialPageRoute(builder: (_) => const CustomerNotificationCentre())); if (!mounted || rideId == null) return; setState(() => tab = 1); }, icon: const Icon(Icons.notifications_none), tooltip: 'Notifications'), TextButton(onPressed: () {}, child: const Text('EN',style: TextStyle(color: emerald,fontWeight: FontWeight.bold))), IconButton(onPressed: () async { await FirebaseAuth.instance.signOut(); }, icon: const Icon(Icons.logout), tooltip: 'Sign out'), const SizedBox(width: 4)]),
    body: tab == 1 ? const CustomerMyRidesScreen() : SafeArea(child: ListView(padding: const EdgeInsets.fromLTRB(16,16,16,24),children: [
      Container(height: 168,padding: const EdgeInsets.all(18),decoration: BoxDecoration(color: ink,borderRadius: BorderRadius.circular(20),gradient: const LinearGradient(colors: [Color(0xFF12251D),Color(0xFF075D3B)],begin: Alignment.topLeft,end: Alignment.bottomRight)),child: Stack(children: [
        const Positioned(right: -5,top: 12,child: Icon(Icons.location_on,size: 100,color: Color(0x3325D58A))),
        Column(crossAxisAlignment: CrossAxisAlignment.start,mainAxisAlignment: MainAxisAlignment.center,children: [const Text('YOUR KONKAN, YOUR RIDE',style: TextStyle(color: Color(0xFF8DE6B8),fontSize: 10,fontWeight: FontWeight.bold,letterSpacing: 1.2)),const SizedBox(height: 9),const Text('Where are you\ngoing today?',style: TextStyle(color: Colors.white,fontSize: 23,fontWeight: FontWeight.w800,height: 1.1)),const SizedBox(height: 12),Container(padding: const EdgeInsets.symmetric(horizontal: 11,vertical: 7),decoration: BoxDecoration(color: emerald,borderRadius: BorderRadius.circular(20)),child: const Text('Safe • Affordable • On-Time',style: TextStyle(color: Colors.white,fontSize: 10,fontWeight: FontWeight.w600)))])
      ])),
      const SizedBox(height: 18),
      const Text('Plan your ride',style: TextStyle(fontWeight: FontWeight.w800,fontSize: 17)),
      const SizedBox(height: 10),
      Container(padding: const EdgeInsets.all(14),decoration: BoxDecoration(color: Colors.white,borderRadius: BorderRadius.circular(16),border: Border.all(color: const Color(0xFFE5ECE7))),child: Column(children: [
        TextField(controller: _pickup, readOnly: true, onTap: () => _chooseLocation(isPickup: true), decoration: const InputDecoration(prefixIcon: Icon(Icons.my_location, color: emerald), labelText: 'Pickup location', hintText: 'Tap to choose on map', border: InputBorder.none, suffixIcon: Icon(Icons.map_outlined))),
        const Divider(height: 22),
        TextField(controller: _drop, readOnly: true, onTap: () => _chooseLocation(isPickup: false), decoration: const InputDecoration(prefixIcon: Icon(Icons.location_on, color: Colors.redAccent), labelText: 'Drop location', hintText: 'Tap to choose on map', border: InputBorder.none, suffixIcon: Icon(Icons.map_outlined))),
        const SizedBox(height: 10),
        Row(children: [
          Expanded(child: ChoiceChip(label: const Text('Ride Now'), selected: !_scheduledBooking, onSelected: (_) => setState(() { _scheduledBooking = false; _scheduledAt = null; }))),
          const SizedBox(width: 8),
          Expanded(child: ChoiceChip(label: const Text('Schedule Ride'), selected: _scheduledBooking, onSelected: (_) => setState(() => _scheduledBooking = true))),
        ]),
        if (_scheduledBooking) ...[
          const SizedBox(height: 8),
          SizedBox(width: double.infinity, child: OutlinedButton.icon(
            onPressed: _chooseSchedule,
            icon: const Icon(Icons.calendar_month_outlined),
            label: Text(_scheduledAt == null ? 'Choose pickup date & time' : 'Pickup: ${_scheduledAt!.day}/${_scheduledAt!.month}/${_scheduledAt!.year} · ${TimeOfDay.fromDateTime(_scheduledAt!).format(context)}'),
          )),
          const Align(alignment: Alignment.centerLeft, child: Text('Schedule 30 minutes to 30 days in advance.', style: TextStyle(fontSize: 10, color: Colors.grey))),
        ],
        const SizedBox(height: 13),
        SizedBox(width: double.infinity,child: FilledButton.icon(onPressed: _quoting ? null : _searchRide,icon: _quoting ? const SizedBox(width: 18,height: 18,child: CircularProgressIndicator(strokeWidth: 2,color: Colors.white)) : const Icon(Icons.search),label: Text(_quoting ? 'Calculating fare…' : 'Get Fare Estimate'),style: FilledButton.styleFrom(backgroundColor: emerald,padding: const EdgeInsets.symmetric(vertical: 14))))
      ])),
      const SizedBox(height: 20),
      Row(mainAxisAlignment: MainAxisAlignment.spaceBetween,children: [const Text('Choose your ride',style: TextStyle(fontSize: 17,fontWeight: FontWeight.w800)),TextButton(onPressed: () {},child: const Text('View all',style: TextStyle(color: emerald)))]),
      GridView.builder(shrinkWrap: true,physics: const NeverScrollableScrollPhysics(),itemCount: rides.length,gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2,childAspectRatio: 1.42,crossAxisSpacing: 10,mainAxisSpacing: 10),itemBuilder: (context,index) {
        final ride=rides[index]; final chosen=selectedRide==index;
        return InkWell(onTap: ()=>setState(()=>selectedRide=index),borderRadius: BorderRadius.circular(14),child: Container(padding: const EdgeInsets.all(12),decoration: BoxDecoration(color: Colors.white,borderRadius: BorderRadius.circular(14),border: Border.all(color: chosen?emerald:const Color(0xFFE5ECE7),width: chosen?1.7:1)),child: Column(crossAxisAlignment: CrossAxisAlignment.start,children: [Row(children: [Icon(ride.icon,color: ink,size: 26),const Spacer(),if(chosen)const Icon(Icons.check_circle,color: emerald,size: 18)]),const Spacer(),Text(ride.name,style: const TextStyle(fontWeight: FontWeight.w800,fontSize: 13)),Text(ride.subtitle,style: const TextStyle(fontSize: 9,color: Colors.grey)),const SizedBox(height: 4),FutureBuilder<Map<String, RideFareConfig>>(
  future: _fareConfigs,
  builder: (context, snapshot) {
    final config = snapshot.data?[['bike', 'auto', 'eco'][index]];
    final label = config == null
      ? 'Fare not configured'
      : 'Min ₹${config.minimumFare.toStringAsFixed(0)} · ₹${config.perKm.toStringAsFixed(1)}/km';
    return Text(label, style: const TextStyle(fontSize: 10, color: emerald, fontWeight: FontWeight.w800));
  },
)])));
      }),
      const SizedBox(height: 18),
      Container(padding: const EdgeInsets.all(13),decoration: BoxDecoration(color: const Color(0xFFEAF7EF),borderRadius: BorderRadius.circular(13)),child: const Row(children: [Icon(Icons.verified_user_outlined,color: emerald),SizedBox(width: 10),Expanded(child: Text('Verified drivers • Clear fares • Support when you need it',style: TextStyle(fontSize: 11,color: Color(0xFF246344),fontWeight: FontWeight.w600)))]))
    ])),
    bottomNavigationBar: NavigationBar(selectedIndex: tab,onDestinationSelected: (v)=>setState(()=>tab=v),destinations: const [NavigationDestination(icon: Icon(Icons.home_outlined),selectedIcon: Icon(Icons.home),label: 'Home'),NavigationDestination(icon: Icon(Icons.receipt_long_outlined),label: 'My Rides'),NavigationDestination(icon: Icon(Icons.local_offer_outlined),label: 'Offers'),NavigationDestination(icon: Icon(Icons.person_outline),label: 'Profile')]),
  );

  void _message(String message) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
}

class AddressField extends StatelessWidget {
  final IconData icon; final Color color; final String label; final String value;
  const AddressField({super.key,required this.icon,required this.color,required this.label,required this.value});
  @override
  Widget build(BuildContext context)=>Row(children:[Icon(icon,color:color,size:19),const SizedBox(width:11),Expanded(child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text(label,style:const TextStyle(fontSize:9,color:Colors.grey)),Text(value,style:const TextStyle(fontSize:12,fontWeight:FontWeight.w600))]))]);
}

class Ride { final String name,subtitle,price,seats; final IconData icon; const Ride(this.name,this.subtitle,this.price,this.icon,this.seats); }
