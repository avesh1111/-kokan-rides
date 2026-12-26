import 'package:flutter/material.dart';

void main() => runApp(const KokanCustomerApp());

class KokanCustomerApp extends StatelessWidget {
  const KokanCustomerApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Kokan Rides', debugShowCheckedModeBanner: false,
    theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF00B978)), scaffoldBackgroundColor: const Color(0xFFF7FAF8), useMaterial3: true),
    home: const CustomerHomePage(),
  );
}

class CustomerHomePage extends StatelessWidget {
  const CustomerHomePage({super.key});
  static const categories = <(String, IconData)>[
    ('Bike', Icons.two_wheeler), ('Auto', Icons.electric_rickshaw),
    ('E-Rickshaw', Icons.electric_car), ('Car', Icons.directions_car),
    ('Taxi', Icons.airport_shuttle),
  ];
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Kokan Rides', style: TextStyle(fontWeight: FontWeight.w800)), actions: [IconButton(onPressed: () {}, icon: const Icon(Icons.language), tooltip: 'Language')]),
    body: ListView(padding: const EdgeInsets.all(20), children: [
      const Text('Your Ride, Your Kokan', style: TextStyle(fontSize: 25, fontWeight: FontWeight.w800)),
      const SizedBox(height: 6), const Text('Book a ride across Konkan, Maharashtra.'),
      const SizedBox(height: 20),
      const Card(elevation: 0, child: Padding(padding: EdgeInsets.all(16), child: Column(children: [
        TextField(decoration: InputDecoration(prefixIcon: Icon(Icons.my_location), labelText: 'Pickup location')),
        SizedBox(height: 10),
        TextField(decoration: InputDecoration(prefixIcon: Icon(Icons.location_on_outlined), labelText: 'Where to?')),
      ]))),
      const SizedBox(height: 22), const Text('Choose your ride', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
      const SizedBox(height: 12),
      ...categories.map((item) => Card(elevation: 0, child: ListTile(
        leading: CircleAvatar(backgroundColor: const Color(0xFFE4F8EF), child: Icon(item.$2, color: const Color(0xFF008F5B))),
        title: Text(item.$1, style: const TextStyle(fontWeight: FontWeight.w600)),
        trailing: const Icon(Icons.chevron_right), onTap: () {},
      ))),
      const SizedBox(height: 12),
      const Text('Live booking, fare quotes, tracking and payments activate after secure backend integration.', style: TextStyle(color: Colors.black54)),
    ]),
  );
}
