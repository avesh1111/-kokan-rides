import 'package:flutter/material.dart';

void main() => runApp(const KokanRidesCustomerApp());

const emerald = Color(0xFF079957);
const ink = Color(0xFF111D19);

class KokanRidesCustomerApp extends StatelessWidget {
  const KokanRidesCustomerApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    title: 'Kokan Rides',
    theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: emerald), scaffoldBackgroundColor: const Color(0xFFF6F8F6), useMaterial3: true, fontFamily: 'Roboto'),
    home: const CustomerHome(),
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
  final rides = const [
    Ride('Bike', '2-wheeler', '₹30 onwards', Icons.two_wheeler, '1'),
    Ride('Auto', '3-wheeler', '₹40 onwards', Icons.electric_rickshaw, '3'),
    Ride('E-Rickshaw', 'Electric', '₹30 onwards', Icons.airport_shuttle, '3'),
    Ride('Car', '4–5 seats', '₹99 onwards', Icons.directions_car, '4'),
    Ride('Taxi', 'Passenger van / tempo', '₹149 onwards', Icons.airport_shuttle, '7'),
  ];

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(backgroundColor: Colors.white, surfaceTintColor: Colors.white, titleSpacing: 16, title: Row(children: [
      Container(width: 38,height: 38,decoration: BoxDecoration(color: ink,borderRadius: BorderRadius.circular(11)),child: const Center(child: Text('KR',style: TextStyle(color: Colors.white,fontWeight: FontWeight.w900)))),
      const SizedBox(width: 10), const Column(crossAxisAlignment: CrossAxisAlignment.start,children: [Text('Kokan Rides',style: TextStyle(fontWeight: FontWeight.w800,fontSize: 17)),Text('Your Ride, Your Kokan',style: TextStyle(fontSize: 10,color: Colors.grey))])
    ]), actions: [TextButton(onPressed: () {}, child: const Text('EN',style: TextStyle(color: emerald,fontWeight: FontWeight.bold))), IconButton(onPressed: () {}, icon: const Icon(Icons.notifications_none)), const SizedBox(width: 4)]),
    body: SafeArea(child: ListView(padding: const EdgeInsets.fromLTRB(16,16,16,24),children: [
      Container(height: 168,padding: const EdgeInsets.all(18),decoration: BoxDecoration(color: ink,borderRadius: BorderRadius.circular(20),gradient: const LinearGradient(colors: [Color(0xFF12251D),Color(0xFF075D3B)],begin: Alignment.topLeft,end: Alignment.bottomRight)),child: Stack(children: [
        const Positioned(right: -5,top: 12,child: Icon(Icons.location_on,size: 100,color: Color(0x3325D58A))),
        Column(crossAxisAlignment: CrossAxisAlignment.start,mainAxisAlignment: MainAxisAlignment.center,children: [const Text('YOUR KONKAN, YOUR RIDE',style: TextStyle(color: Color(0xFF8DE6B8),fontSize: 10,fontWeight: FontWeight.bold,letterSpacing: 1.2)),const SizedBox(height: 9),const Text('Where are you\ngoing today?',style: TextStyle(color: Colors.white,fontSize: 23,fontWeight: FontWeight.w800,height: 1.1)),const SizedBox(height: 12),Container(padding: const EdgeInsets.symmetric(horizontal: 11,vertical: 7),decoration: BoxDecoration(color: emerald,borderRadius: BorderRadius.circular(20)),child: const Text('Safe • Affordable • On-Time',style: TextStyle(color: Colors.white,fontSize: 10,fontWeight: FontWeight.w600)))])
      ])),
      const SizedBox(height: 18),
      const Text('Plan your ride',style: TextStyle(fontWeight: FontWeight.w800,fontSize: 17)),
      const SizedBox(height: 10),
      Container(padding: const EdgeInsets.all(14),decoration: BoxDecoration(color: Colors.white,borderRadius: BorderRadius.circular(16),border: Border.all(color: const Color(0xFFE5ECE7))),child: Column(children: [
        const AddressField(icon: Icons.my_location,color: emerald,label: 'Pickup',value: 'Choose pickup location'),
        const Divider(height: 22),
        const AddressField(icon: Icons.location_on,color: Colors.redAccent,label: 'Drop',value: 'Where would you like to go?'),
        const SizedBox(height: 13),
        SizedBox(width: double.infinity,child: FilledButton.icon(onPressed: () => _message('Location search will be connected to Google Maps.'),icon: const Icon(Icons.search),label: const Text('Search Rides'),style: FilledButton.styleFrom(backgroundColor: emerald,padding: const EdgeInsets.symmetric(vertical: 14))))
      ])),
      const SizedBox(height: 20),
      Row(mainAxisAlignment: MainAxisAlignment.spaceBetween,children: [const Text('Choose your ride',style: TextStyle(fontSize: 17,fontWeight: FontWeight.w800)),TextButton(onPressed: () {},child: const Text('View all',style: TextStyle(color: emerald)))]),
      GridView.builder(shrinkWrap: true,physics: const NeverScrollableScrollPhysics(),itemCount: rides.length,gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2,childAspectRatio: 1.42,crossAxisSpacing: 10,mainAxisSpacing: 10),itemBuilder: (context,index) {
        final ride=rides[index]; final chosen=selectedRide==index;
        return InkWell(onTap: ()=>setState(()=>selectedRide=index),borderRadius: BorderRadius.circular(14),child: Container(padding: const EdgeInsets.all(12),decoration: BoxDecoration(color: Colors.white,borderRadius: BorderRadius.circular(14),border: Border.all(color: chosen?emerald:const Color(0xFFE5ECE7),width: chosen?1.7:1)),child: Column(crossAxisAlignment: CrossAxisAlignment.start,children: [Row(children: [Icon(ride.icon,color: ink,size: 26),const Spacer(),if(chosen)const Icon(Icons.check_circle,color: emerald,size: 18)]),const Spacer(),Text(ride.name,style: const TextStyle(fontWeight: FontWeight.w800,fontSize: 13)),Text(ride.subtitle,style: const TextStyle(fontSize: 9,color: Colors.grey)),const SizedBox(height: 4),Text(ride.price,style: const TextStyle(fontSize: 11,color: emerald,fontWeight: FontWeight.w800))])));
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
