import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

void main() => runApp(const KokanRidesDemo());

class KokanRidesDemo extends StatefulWidget {
  const KokanRidesDemo({super.key});
  @override
  State<KokanRidesDemo> createState() => _KokanRidesDemoState();
}

class _KokanRidesDemoState extends State<KokanRidesDemo> {
  late final WebViewController controller;
  @override
  void initState() {
    super.initState();
    controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFFF4F8F5))
      ..loadFlutterAsset('assets/index.html');
  }
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Kokan Rides Demo',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF00B978)), useMaterial3: true),
    home: Scaffold(
      body: SafeArea(child: WebViewWidget(controller: controller)),
    ),
  );
}
