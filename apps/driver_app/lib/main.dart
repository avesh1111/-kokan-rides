import 'package:flutter/material.dart';

void main() => runApp(const KokanDriverApp());

class KokanDriverApp extends StatelessWidget {
  const KokanDriverApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Kokan Rides Driver', debugShowCheckedModeBanner: false,
    theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF00B978)), useMaterial3: true),
    home: const DriverHomePage(),
  );
}

class DriverHomePage extends StatelessWidget {
  const DriverHomePage({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Kokan Rides Driver', style: TextStyle(fontWeight: FontWeight.w800)), actions: [IconButton(onPressed: () {}, icon: const Icon(Icons.language), tooltip: 'Language')]),
    body: ListView(padding: const EdgeInsets.all(20), children: [
      Container(padding: const EdgeInsets.all(20), decoration: BoxDecoration(color: const Color(0xFFFFF4CC), borderRadius: BorderRadius.circular(20)), child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(Icons.directions_car_filled, size: 34, color: Color(0xFF8A6500)), SizedBox(height: 10),
        Text('Welcome, Driver', style: TextStyle(fontSize: 23, fontWeight: FontWeight.w800)),
        SizedBox(height: 6), Text('Complete registration and document verification to request admin approval.'),
      ])),
      const SizedBox(height: 20),
      const ListTile(leading: Icon(Icons.badge_outlined), title: Text('Driver registration'), subtitle: Text('Profile and identity details')),
      const ListTile(leading: Icon(Icons.upload_file), title: Text('Upload documents'), subtitle: Text('Driving licence, vehicle and required documents')),
      const ListTile(leading: Icon(Icons.verified_user_outlined), title: Text('Approval status'), subtitle: Text('Go online only after admin approval')),
      const ListTile(leading: Icon(Icons.toggle_off), title: Text('Go online'), subtitle: Text('Locked until approval and backend connection')),
      const SizedBox(height: 12),
      const Text('Ride requests, navigation, ride OTP, earnings and payouts require secure backend integration.', style: TextStyle(color: Colors.black54)),
    ]),
  );
}
