import 'dart:async';
import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:url_launcher/url_launcher.dart';
import '../services/customer_ride_history_service.dart';
import '../services/customer_ride_lifecycle_service.dart';
import '../services/customer_ride_tracking_service.dart';

const _green = Color(0xFF079957);

class CustomerMyRidesScreen extends StatefulWidget {
  const CustomerMyRidesScreen({super.key});
  @override
  State<CustomerMyRidesScreen> createState() => _CustomerMyRidesScreenState();
}

class _CustomerMyRidesScreenState extends State<CustomerMyRidesScreen> with WidgetsBindingObserver {
  final _history = CustomerRideHistoryService();
  late Future<List<CustomerRideRecord>> _rides;
  String? _selectedRideId;
  RideStartCode? _startCode;
  bool _codeBusy = false;
  bool _refreshingRides = false;

  Timer? _statusTimer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _rides = _history.loadMyRides();
    _startStatusPolling();
  }

  void _startStatusPolling() {
    _statusTimer?.cancel();
    // Poll only while this screen is visible. This is periodic refresh,
    // not a Firestore real-time stream.
    _statusTimer = Timer.periodic(const Duration(seconds: 15), (_) {
      if (mounted) _refresh(keepStartCode: true);
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _refresh(keepStartCode: true);
      _startStatusPolling();
    } else {
      _statusTimer?.cancel();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _statusTimer?.cancel();
    super.dispose();
  }

  Future<void> _refresh({bool keepStartCode = false}) async {
    if (!mounted || _refreshingRides) return;
    _refreshingRides = true;
    final request = _history.loadMyRides();
    setState(() {
      _rides = request;
      if (!keepStartCode) _startCode = null;
    });
    try {
      await request;
    } catch (_) {
      // FutureBuilder displays the load error and the next poll can retry.
    } finally {
      _refreshingRides = false;
    }
  }

  Future<void> _showStartCode(CustomerRideRecord ride) async {
    setState(() => _codeBusy = true);
    try {
      final code = await CustomerRideLifecycleService().generateStartCode(ride.id);
      if (!mounted) return;
      setState(() { _startCode = code; _selectedRideId = ride.id; });
      showDialog<void>(context: context, builder: (context) => AlertDialog(
        title: const Text('Your ride start code'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          const Text('Show this 6-digit code to your Kokan Rides driver when you are ready to start.'),
          const SizedBox(height: 16),
          SelectableText(code.otp, style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w900, letterSpacing: 7, color: _green)),
          const SizedBox(height: 8),
          const Text('Valid for 10 minutes. Do not share it before you meet your driver.', textAlign: TextAlign.center, style: TextStyle(fontSize: 11, color: Colors.black54)),
        ]),
        actions: [TextButton(onPressed: () => Navigator.pop(context), child: const Text('Close'))],
      ));
    } catch (error) {
      if (mounted) _message('Start code unavailable: $error');
    } finally { if (mounted) setState(() => _codeBusy = false); }
  }

  void _message(String value) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(value)));
  Future<void> _cancelRide(CustomerRideRecord ride) async {
    final reasonController = TextEditingController();
    final reason = await showDialog<String>(context: context, builder: (dialogContext) => AlertDialog(
      title: const Text('Cancel this ride?'),
      content: TextField(controller: reasonController, maxLength: 500, minLines: 2, maxLines: 4, decoration: const InputDecoration(labelText: 'Cancellation reason', hintText: 'Tell us why you are cancelling')),
      actions: [
        TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Keep ride')),
        FilledButton(onPressed: () => Navigator.pop(dialogContext, reasonController.text.trim()), child: const Text('Confirm cancellation')),
      ],
    ));
    reasonController.dispose();
    if (reason == null) return;
    if (reason.length < 3) { _message('Please enter a short cancellation reason.'); return; }
    try {
      final result = await CustomerRideLifecycleService().cancelRide(ride.id, reason);
      final fee = (result['cancellationFeeAmount'] as num?)?.toDouble() ?? 0;
      _message(fee > 0 ? 'Ride cancelled. A cancellation fee of ₹${fee.toStringAsFixed(0)} is pending review; no payment was charged.' : 'Ride cancelled.');
      _refresh();
    } catch (error) { _message('Could not cancel ride: $error'); }
  }


  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('My Rides', style: TextStyle(fontWeight: FontWeight.w800)), actions: [IconButton(onPressed: _refresh, icon: const Icon(Icons.refresh), tooltip: 'Refresh rides')]),
    body: FutureBuilder<List<CustomerRideRecord>>(
      future: _rides,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) return const Center(child: CircularProgressIndicator());
        if (snapshot.hasError) return Center(child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [const Icon(Icons.cloud_off, size: 38), const SizedBox(height: 10), Text('Could not load your rides. ${snapshot.error}', textAlign: TextAlign.center), const SizedBox(height: 12), FilledButton(onPressed: _refresh, child: const Text('Retry'))])));
        final rides = snapshot.data ?? const [];
        if (rides.isEmpty) return const Center(child: Padding(padding: EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [Icon(Icons.directions_car_outlined, size: 48, color: _green), SizedBox(height: 12), Text('Your rides will appear here.', style: TextStyle(fontWeight: FontWeight.w700)), SizedBox(height: 4), Text('You have not booked a ride yet.', style: TextStyle(color: Colors.black54))])));
        return ListView(padding: const EdgeInsets.all(16), children: [
          for (final ride in rides) _RideCard(
            ride: ride,
            codeBusy: _codeBusy && _selectedRideId == ride.id,
            onStartCode: ride.status == 'driver_accepted' ? () => _showStartCode(ride) : null,
            onCancel: ['scheduled', 'searching', 'driver_assigned', 'driver_accepted'].contains(ride.status) ? () => _cancelRide(ride) : null,
            onTrack: ride.driverAssigned && !['completed', 'cancelled'].contains(ride.status) ? () => Navigator.push(context, MaterialPageRoute(builder: (_) => CustomerActiveRideTrackingScreen(ride: ride))) : null,
          ),
        ]);
      },
    ),
  );
}

class _RideCard extends StatelessWidget {
  const _RideCard({required this.ride, this.onStartCode, this.onTrack, this.onCancel, this.codeBusy = false});
  final CustomerRideRecord ride;
  final VoidCallback? onStartCode, onTrack, onCancel;
  final bool codeBusy;

  @override
  Widget build(BuildContext context) {
    final fare = ride.finalFare ?? ride.quotedFare;
    final active = ['driver_assigned', 'driver_accepted', 'in_progress'].contains(ride.status);
    return Container(
      margin: const EdgeInsets.only(bottom: 12), padding: const EdgeInsets.all(15),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: const Color(0xFFE2EAE4))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [Expanded(child: Text('${ride.category.toUpperCase()} · ${ride.bookingType == 'scheduled' ? 'Scheduled' : 'Ride Now'}', style: const TextStyle(fontWeight: FontWeight.w800))), _StatusPill(status: ride.status)]),
        const SizedBox(height: 10),
        Text('Pickup: ${ride.pickup}', style: const TextStyle(fontSize: 12)),
        Text('Drop: ${ride.drop}', style: const TextStyle(fontSize: 12)),
        const SizedBox(height: 8),
        if (ride.scheduledAt != null) Text('Pickup time: ${ride.scheduledAt!.toLocal()}', style: const TextStyle(fontSize: 11, color: Colors.black54)),
        if (fare != null) Text('Fare: ₹${fare.toStringAsFixed(0)}', style: const TextStyle(fontWeight: FontWeight.w800, color: _green)),
        Text('Payment: ${ride.paymentStatus} ${ride.paymentMethod == null ? '' : '· ${ride.paymentMethod!.toUpperCase()}'}', style: const TextStyle(fontSize: 11, color: Colors.black54)),
        if (onCancel != null) SizedBox(width: double.infinity, child: TextButton.icon(onPressed: onCancel, icon: const Icon(Icons.cancel_outlined, color: Colors.red), label: const Text('Cancel ride', style: TextStyle(color: Colors.red)))),
        if (ride.status == 'completed') _RideReviewForm(rideId: ride.id),
        _RideSupportForm(rideId: ride.id),
        if (active) ...[
          const SizedBox(height: 10),
          if (onTrack != null) SizedBox(width: double.infinity, child: OutlinedButton.icon(onPressed: onTrack, icon: const Icon(Icons.location_on_outlined), label: const Text('Track your ride'))),
          if (onStartCode != null) SizedBox(width: double.infinity, child: FilledButton.icon(onPressed: codeBusy ? null : onStartCode, icon: const Icon(Icons.lock_clock), label: Text(codeBusy ? 'Generating code…' : 'Show ride start OTP'))),
        ],
        const SizedBox(height: 4),
        Text('Ride ID: ${ride.id}', style: const TextStyle(fontSize: 9, color: Colors.black38)),
      ]),
    );
  }
}

class _RideReviewForm extends StatefulWidget {
  const _RideReviewForm({required this.rideId});
  final String rideId;
  @override
  State<_RideReviewForm> createState() => _RideReviewFormState();
}

class _RideReviewFormState extends State<_RideReviewForm> {
  final _comment = TextEditingController();
  final _service = CustomerRideTrackingService();
  int _rating = 5;
  bool _busy = false;
  bool _submitted = false;

  @override
  void dispose() { _comment.dispose(); super.dispose(); }

  Future<void> _submit() async {
    if (_busy || _submitted) return;
    setState(() => _busy = true);
    try {
      await _service.submitReview(rideId: widget.rideId, rating: _rating, comment: _comment.text.trim());
      if (!mounted) return;
      setState(() => _submitted = true);
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Thank you! Your driver rating has been saved.')));
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Review could not be submitted: $error')));
    } finally { if (mounted) setState(() => _busy = false); }
  }

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(top: 12),
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(color: const Color(0xFFF5FAF6), borderRadius: BorderRadius.circular(11)),
    child: _submitted
      ? const Row(children: [Icon(Icons.check_circle, color: _green, size: 18), SizedBox(width: 8), Expanded(child: Text('Thanks for rating your driver.', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: _green)))])
      : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Rate your ride', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12)),
          const SizedBox(height: 7),
          Row(children: List.generate(5, (index) => IconButton(
            onPressed: _busy ? null : () => setState(() => _rating = index + 1),
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
            icon: Icon(index < _rating ? Icons.star : Icons.star_border, color: const Color(0xFFE6A323), size: 26),
          ))),
          TextField(controller: _comment, enabled: !_busy, maxLength: 500, maxLines: 2, decoration: const InputDecoration(hintText: 'Share feedback (optional)', isDense: true, border: OutlineInputBorder(), counterText: '')),
          const SizedBox(height: 7),
          SizedBox(width: double.infinity, child: FilledButton(
            onPressed: _busy ? null : _submit,
            style: FilledButton.styleFrom(backgroundColor: _green),
            child: Text(_busy ? 'Submitting…' : 'Submit rating'),
          )),
        ]),
  );
}

class _RideSupportForm extends StatefulWidget {
  const _RideSupportForm({required this.rideId});
  final String rideId;
  @override
  State<_RideSupportForm> createState() => _RideSupportFormState();
}

class _RideSupportFormState extends State<_RideSupportForm> {
  final _description = TextEditingController();
  final _service = CustomerRideTrackingService();
  String _category = 'ride_issue';
  bool _busy = false;
  String? _ticketId;
  @override
  void dispose() { _description.dispose(); super.dispose(); }

  Future<void> _send() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      final id = await _service.submitSupportTicket(rideId: widget.rideId, category: _category, description: _description.text.trim());
      if (mounted) setState(() => _ticketId = id);
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Support request failed: $error')));
    } finally { if (mounted) setState(() => _busy = false); }
  }

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(top: 10),
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(color: const Color(0xFFF7FAF8), borderRadius: BorderRadius.circular(11)),
    child: _ticketId != null
      ? Text('Support ticket submitted: $_ticketId', style: const TextStyle(color: _green, fontWeight: FontWeight.w700, fontSize: 11))
      : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Need help with this ride?', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12)),
          const SizedBox(height: 8),
          DropdownButtonFormField<String>(
            value: _category,
            decoration: const InputDecoration(isDense: true, border: OutlineInputBorder(), labelText: 'Issue category'),
            items: const [
              DropdownMenuItem(value: 'ride_issue', child: Text('Ride issue')),
              DropdownMenuItem(value: 'driver_behaviour', child: Text('Driver behaviour')),
              DropdownMenuItem(value: 'fare_or_payment', child: Text('Fare or payment')),
              DropdownMenuItem(value: 'lost_item', child: Text('Lost item')),
              DropdownMenuItem(value: 'safety', child: Text('Safety concern')),
              DropdownMenuItem(value: 'other', child: Text('Other')),
            ],
            onChanged: _busy ? null : (value) => setState(() => _category = value ?? 'ride_issue'),
          ),
          const SizedBox(height: 8),
          TextField(controller: _description, enabled: !_busy, maxLength: 1500, minLines: 2, maxLines: 4, decoration: const InputDecoration(hintText: 'Describe your issue (10–1500 characters)', border: OutlineInputBorder(), counterText: '')),
          const SizedBox(height: 8),
          SizedBox(width: double.infinity, child: OutlinedButton.icon(onPressed: _busy ? null : _send, icon: const Icon(Icons.support_agent), label: Text(_busy ? 'Submitting…' : 'Contact support / request review'))),
        ]),
  );
}

class _StatusPill extends StatelessWidget {
  const _StatusPill({required this.status});
  final String status;
  @override
  Widget build(BuildContext context) => Container(padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5), decoration: BoxDecoration(color: const Color(0xFFEAF7EF), borderRadius: BorderRadius.circular(20)), child: Text(status.replaceAll('_', ' ').toUpperCase(), style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w800, color: Color(0xFF246344))));
}

class CustomerActiveRideTrackingScreen extends StatefulWidget {
  const CustomerActiveRideTrackingScreen({super.key, required this.ride});
  final CustomerRideRecord ride;
  @override
  State<CustomerActiveRideTrackingScreen> createState() => _CustomerActiveRideTrackingScreenState();
}

class _CustomerActiveRideTrackingScreenState extends State<CustomerActiveRideTrackingScreen> with WidgetsBindingObserver {
  final _service = CustomerRideTrackingService();
  RideTrackingSnapshot? _snapshot;
  Future<CustomerRideDriverDetails>? _driverDetails;
  String? _error;
  bool _loading = false;
  Timer? _timer;
  GoogleMapController? _mapController;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
    _driverDetails = _service.getDriverDetails(widget.ride.id);
    _startPolling();
  }

  void _startPolling() {
    _timer?.cancel();
    if (_snapshot?.isTerminal == true) return;
    _timer = Timer.periodic(const Duration(seconds: 15), (_) => _load());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      if (_snapshot?.isTerminal != true) {
        _load();
        _startPolling();
      }
    } else if (state == AppLifecycleState.inactive ||
        state == AppLifecycleState.paused ||
        state == AppLifecycleState.detached) {
      _timer?.cancel();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    final controller = _mapController;
    _mapController = null;
    controller?.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    if (_loading || !mounted) return;
    _loading = true;
    try {
      final result = await _service.getSnapshot(widget.ride.id);
      if (!mounted) return;
      final previous = _snapshot;
      setState(() { _snapshot = result; _error = null; });
      if (result.hasLocation && _mapController != null &&
          (previous?.latitude != result.latitude || previous?.longitude != result.longitude)) {
        await _mapController!.animateCamera(CameraUpdate.newLatLng(
          LatLng(result.latitude!, result.longitude!),
        ));
      }
      if (result.isTerminal) _timer?.cancel();
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      _loading = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final point = _snapshot;
    final fresh = point?.isFresh(staleAfter: const Duration(seconds: 60)) ?? false;
    final rideStatus = point?.status ?? widget.ride.status;
    final terminal = point?.isTerminal ?? false;
    return Scaffold(
      appBar: AppBar(title: const Text('Track your ride'), actions: [IconButton(onPressed: _load, icon: const Icon(Icons.refresh))]),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Container(padding: const EdgeInsets.all(18), decoration: BoxDecoration(color: const Color(0xFF111D19), borderRadius: BorderRadius.circular(18)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('KOKAN RIDES · LIVE STATUS', style: TextStyle(color: Color(0xFF8DE6B8), fontSize: 10, fontWeight: FontWeight.bold, letterSpacing: 1)),
          const SizedBox(height: 8),
          Text((point?.status ?? widget.ride.status).replaceAll('_', ' ').toUpperCase(), style: const TextStyle(color: Colors.white, fontSize: 21, fontWeight: FontWeight.w900)),
          const SizedBox(height: 6),
          Text(
            terminal
                ? 'This ride has ended. Live location updates are stopped.'
                : rideStatus == 'in_progress'
                    ? 'Location checks every 15 seconds while this screen is open.'
                    : 'Live driver location appears after the ride starts.',
            style: const TextStyle(color: Colors.white70, fontSize: 11),
          ),
        ])),
        const SizedBox(height: 14),
        FutureBuilder<CustomerRideDriverDetails>(
          future: _driverDetails,
          builder: (context, snapshot) {
            final driver = snapshot.data;
            return Container(
              padding: const EdgeInsets.all(16),
              margin: const EdgeInsets.only(bottom: 14),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: const Color(0xFFE2EAE4))),
              child: snapshot.connectionState != ConnectionState.done
                  ? const Text('Loading verified driver details…')
                  : snapshot.hasError
                      ? Text('Driver details are not available yet. ${snapshot.error}', style: const TextStyle(fontSize: 12, color: Colors.black54))
                      : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          const Text('YOUR DRIVER', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w900, letterSpacing: 1, color: _green)),
                          const SizedBox(height: 10),
                          Row(children: [
                            CircleAvatar(radius: 27, backgroundColor: const Color(0xFFEAF7EF), backgroundImage: driver?.profilePhotoUrl != null ? NetworkImage(driver!.profilePhotoUrl!) : null, child: driver?.profilePhotoUrl == null ? const Icon(Icons.person, color: _green, size: 27) : null),
                            const SizedBox(width: 12),
                            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(driver?.name ?? 'Kokan Rides Driver', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                              Text([driver?.vehicleModel, driver?.category?.toUpperCase()].whereType<String>().where((v) => v.isNotEmpty).join(' · '), style: const TextStyle(fontSize: 11, color: Colors.black54)),
                            ])),
                            if (driver?.phone != null && driver!.phone!.isNotEmpty)
                              FilledButton.icon(
                                onPressed: () async {
                                  final uri = Uri(scheme: 'tel', path: driver.phone);
                                  if (await canLaunchUrl(uri)) { await launchUrl(uri); }
                                },
                                icon: const Icon(Icons.call, size: 16),
                                label: const Text('Call'),
                                style: FilledButton.styleFrom(backgroundColor: _green),
                              ),
                          ]),
                          if (driver?.vehicleNumber != null) ...[
                            const SizedBox(height: 12),
                            Container(width: double.infinity, padding: const EdgeInsets.all(11), decoration: BoxDecoration(color: const Color(0xFFF3F6F4), borderRadius: BorderRadius.circular(10)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              const Text('VEHICLE NUMBER', style: TextStyle(fontSize: 9, color: Colors.black54, fontWeight: FontWeight.w700)),
                              Text(driver!.vehicleNumber!, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900, letterSpacing: 1.2)),
                            ])),
                          ],
                        ]),
            );
          },
        ),
        Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(15), border: Border.all(color: const Color(0xFFE2EAE4))), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Driver location', style: TextStyle(fontWeight: FontWeight.w800)),
          const SizedBox(height: 10),
          if (point?.hasLocation == true) ...[
            SizedBox(
              height: 250,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(13),
                child: GoogleMap(
                  initialCameraPosition: CameraPosition(target: LatLng(point!.latitude!, point.longitude!), zoom: 15),
                  onMapCreated: (controller) {
                    _mapController = controller;
                    if (point.hasLocation) {
                      controller.moveCamera(CameraUpdate.newLatLng(
                        LatLng(point.latitude!, point.longitude!),
                      ));
                    }
                  },
                  markers: {
                    Marker(
                      markerId: const MarkerId('kokan-driver'),
                      position: LatLng(point.latitude!, point.longitude!),
                      infoWindow: const InfoWindow(title: 'Your Kokan Rides driver'),
                    ),
                  },
                  myLocationButtonEnabled: false,
                  zoomControlsEnabled: true,
                  mapToolbarEnabled: false,
                ),
              ),
            ),
            const SizedBox(height: 8),
            Text(
              fresh ? 'Location updated recently' : point.freshnessLabel(staleAfter: const Duration(seconds: 60)),
              style: TextStyle(fontSize: 11, color: fresh ? _green : Colors.deepOrange, fontWeight: FontWeight.w700),
            ),
            if (point.updatedAt != null)
              Text('Last update: ${DateTime.fromMillisecondsSinceEpoch(point.updatedAt!).toLocal()}', style: const TextStyle(fontSize: 10, color: Colors.black54)),
            if (!fresh)
              const Padding(
                padding: EdgeInsets.only(top: 5),
                child: Text('This marker may not show the driver’s current position. Please use the ride status and contact your driver if needed.', style: TextStyle(fontSize: 11, color: Colors.deepOrange)),
              ),
          ] else const SizedBox(height: 48, child: Center(child: Text('Waiting for the driver to share GPS location…', style: TextStyle(color: Colors.black54)))),
          if (_error != null) Text(_error!, style: const TextStyle(color: Colors.red, fontSize: 10)),
          const SizedBox(height: 8),
          const Text('Map updates when a new driver location snapshot is received.', style: TextStyle(fontSize: 10, color: Colors.black45)),
        ])),
        const SizedBox(height: 12),
        Text('Pickup: ${widget.ride.pickup}'),
        Text('Drop: ${widget.ride.drop}'),
      ]),
    );
  }
}
