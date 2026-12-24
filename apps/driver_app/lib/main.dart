import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';

import 'screens/driver_login_screen.dart';
import 'screens/driver_registration_screen.dart';
import 'services/driver_availability_service.dart';
import 'screens/driver_scheduled_rides_panel.dart';
import 'screens/driver_earnings_panel.dart';
import 'screens/driver_payout_profile_panel.dart';
import 'screens/driver_attendance_performance_panel.dart';
import 'screens/driver_earnings_statement_panel.dart';
import 'screens/driver_payout_history_panel.dart';
import 'screens/driver_notification_centre.dart';
import 'services/driver_push_service.dart';
import 'dart:async';

const green = Color(0xFF079957);
const dark = Color(0xFF111D19);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    // Android requires google-services.json + Google Services Gradle plugin.
    // iOS requires GoogleService-Info.plist. No secrets are committed here.
    await Firebase.initializeApp();
    runApp(const KokanRidesDriverApp());
  } catch (error) {
    runApp(FirebaseSetupError(error: error.toString()));
  }
}

class KokanRidesDriverApp extends StatelessWidget {
  const KokanRidesDriverApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    title: 'Kokan Rides Driver',
    theme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(seedColor: green),
      scaffoldBackgroundColor: const Color(0xFFF5F8F6),
    ),
    home: const DriverAuthGate(),
  );
}

class FirebaseSetupError extends StatelessWidget {
  const FirebaseSetupError({super.key, required this.error});
  final String error;

  @override
  Widget build(BuildContext context) => MaterialApp(
    home: Scaffold(
      body: SafeArea(child: Center(child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          const Icon(Icons.cloud_off, size: 44, color: Colors.orange),
          const SizedBox(height: 14),
          const Text('Firebase setup required', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          const Text('Add the Android google-services.json / iOS GoogleService-Info.plist and native Firebase Gradle/Pods setup, then restart the app.', textAlign: TextAlign.center),
          const SizedBox(height: 10),
          Text(error, style: const TextStyle(fontSize: 10, color: Colors.grey), textAlign: TextAlign.center),
        ]),
      ))),
    ),
  );
}

class DriverAuthGate extends StatelessWidget {
  const DriverAuthGate({super.key});

  @override
  Widget build(BuildContext context) => StreamBuilder<User?>(
    stream: FirebaseAuth.instance.authStateChanges(),
    builder: (context, snapshot) {
      if (snapshot.connectionState == ConnectionState.waiting) {
        return const _MessageScreen(title: 'Checking your session…');
      }
      final user = snapshot.data;
      if (user == null) return const DriverLoginScreen();
      return DriverAccessGate(key: ValueKey(user.uid));
    },
  );
}

class DriverAccessGate extends StatefulWidget {
  const DriverAccessGate({super.key});
  @override
  State<DriverAccessGate> createState() => _DriverAccessGateState();
}

class _DriverAccessGateState extends State<DriverAccessGate> {
  late Future<Map<String, dynamic>> _status;

  @override
  void initState() {
    super.initState();
    _status = _loadStatus();
  }

  Future<Map<String, dynamic>> _loadStatus() async {
    final call = FirebaseFunctions.instance.httpsCallable('getDriverAccessStatus');
    final result = await call.call<Map<String, dynamic>>();
    return result.data;
  }

  void _refresh() => setState(() { _status = _loadStatus(); });

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
    future: _status,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const _MessageScreen(title: 'Checking driver approval…');
      }
      if (snapshot.hasError) {
        return _MessageScreen(
          title: 'Could not verify driver status',
          message: snapshot.error.toString(),
          actionLabel: 'Retry',
          onAction: _refresh,
        );
      }
      final data = snapshot.data!;
      if (data['hasApplication'] != true) {
        return DriverRegistrationScreen(onSubmitted: _refresh);
      }
      final review = data['reviewStatus']?.toString() ?? 'pending';
      final account = data['accountStatus']?.toString() ?? 'inactive';
      if (review != 'approved') {
        return _MessageScreen(
          title: review == 'rejected' ? 'Application not approved' : 'Application under review',
          message: review == 'rejected'
            ? 'Your application was not approved. Please contact Kokan Rides support.'
            : 'Your documents are being reviewed by the Kokan Rides team. You cannot go online until approval.',
          actionLabel: 'Refresh status',
          onAction: _refresh,
          onSignOut: () => FirebaseAuth.instance.signOut(),
        );
      }
      if (account != 'active') {
        return _MessageScreen(
          title: 'Driver account suspended',
          message: 'Your account is currently suspended. Please contact Kokan Rides support.',
          actionLabel: 'Refresh status',
          onAction: _refresh,
          onSignOut: () => FirebaseAuth.instance.signOut(),
        );
      }
      return DriverHome(onStatusChanged: _refresh);
    },
  );
}

class _MessageScreen extends StatelessWidget {
  const _MessageScreen({
    required this.title,
    this.message,
    this.actionLabel,
    this.onAction,
    this.onSignOut,
  });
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
        const CircleAvatar(radius: 28, backgroundColor: Color(0xFFE7F5EC), child: Icon(Icons.verified_user_outlined, color: green, size: 30)),
        const SizedBox(height: 18),
        Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: dark)),
        if (message != null) ...[const SizedBox(height: 8), Text(message!, textAlign: TextAlign.center, style: const TextStyle(color: Colors.black54, height: 1.4))],
        if (onAction != null && actionLabel != null) ...[const SizedBox(height: 18), FilledButton(onPressed: onAction, child: Text(actionLabel!))],
        if (onSignOut != null) TextButton(onPressed: onSignOut, child: const Text('Sign out')),
      ]),
    ))),
  );
}

class DriverHome extends StatefulWidget {
  const DriverHome({super.key, this.onStatusChanged});
  final VoidCallback? onStatusChanged;
  @override
  State<DriverHome> createState() => _DriverHomeState();
}

class _DriverHomeState extends State<DriverHome> with WidgetsBindingObserver {
  final _availability = DriverAvailabilityService();
  bool online = false;
  bool busy = false;
  int tab = 0;
  StreamSubscription? _pushSubscription;
  StreamSubscription? _openedPushSubscription;
  DriverPushService? _pushService;
  Timer? _availabilityRefreshTimer;
  int _availabilitySyncVersion = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _loadAvailability();
    _startAvailabilityRefresh();
    _setupPush();
  }

  void _startAvailabilityRefresh() {
    _availabilityRefreshTimer?.cancel();
    _availabilityRefreshTimer =
        Timer.periodic(const Duration(seconds: 30), (_) {
      if (mounted && !busy) _loadAvailability(silent: true);
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _loadAvailability(silent: true);
      _startAvailabilityRefresh();
    } else {
      _availabilityRefreshTimer?.cancel();
    }
  }

  Future<void> _loadAvailability({bool silent = false}) async {
    final requestVersion = ++_availabilitySyncVersion;
    try {
      final current = await _availability.getOnline();
      if (!mounted || requestVersion != _availabilitySyncVersion) return;
      if (current != online) setState(() => online = current);
    } catch (error) {
      if (requestVersion == _availabilitySyncVersion && !silent && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not sync online status: $error')),
        );
      }
    }
  }

  Future<void> _setupPush() async {
    try {
      final push = DriverPushService();
      _pushService = push;
      _pushSubscription = push.foregroundMessages.listen(_handlePushMessage);
      _openedPushSubscription =
          push.openedFromBackground.listen((message) {
        _handlePushMessage(message, showBanner: false);
      });
      await push.register();
      final launchMessage = await push.getInitialMessage();
      if (launchMessage != null) {
        _handlePushMessage(launchMessage, showBanner: false);
      }
    } catch (_) {
      // Availability and ride history remain usable if notifications are disabled.
    }
  }

  void _handlePushMessage(RemoteMessage message, {bool showBanner = true}) {
    if (!mounted) return;
    final rideId = message.data['rideId'];
    if (rideId is String && rideId.isNotEmpty) {
      setState(() => tab = 1);
    }
    if (showBanner) {
      final title = message.notification?.title ?? 'Kokan Rides update';
      final body = message.notification?.body ??
          'A ride assignment or account update is available.';
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('$title: $body')),
      );
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _availabilityRefreshTimer?.cancel();
    _pushSubscription?.cancel();
    _openedPushSubscription?.cancel();
    _pushService?.dispose();
    super.dispose();
  }

  Future<void> _signOut() async {
    try {
      await _pushService?.unregister();
    } catch (_) {
      // Sign-out must remain possible even if token cleanup is temporarily offline.
    }
    await FirebaseAuth.instance.signOut();
  }

  Future<void> _setOnline(bool value) async {
    if (busy) return;
    // Invalidate any older availability read before changing server state.
    _availabilitySyncVersion++;
    setState(() => busy = true);
    try {
      final confirmed = await _availability.setOnline(value);
      if (!mounted) return;
      setState(() => online = confirmed);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(confirmed ? 'You are now online.' : 'You are now offline.')));
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Availability not changed: $error')));
      widget.onStatusChanged?.call();
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.white,
      title: const Row(children: [
        CircleAvatar(backgroundColor: dark, child: Text('KR', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w900))),
        SizedBox(width: 10),
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Kokan Rides', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
          Text('DRIVER PARTNER', style: TextStyle(fontSize: 9, color: Colors.grey, letterSpacing: 1.1)),
        ]),
      ]),
      actions: [IconButton(onPressed: _signOut, icon: const Icon(Icons.logout)), const SizedBox(width: 6)],
    ),
    body: SafeArea(child: IndexedStack(index: tab, children: [
      ListView(padding: const EdgeInsets.all(16), children: [
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(color: dark, borderRadius: BorderRadius.circular(18)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('DRIVER PARTNER', style: TextStyle(color: Color(0xFF8DE6B8), fontSize: 10, fontWeight: FontWeight.bold, letterSpacing: 1)),
            const SizedBox(height: 6),
            const Text('Ready to ride?', style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800)),
            const SizedBox(height: 15),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
              decoration: BoxDecoration(color: online ? green : const Color(0xFF34443B), borderRadius: BorderRadius.circular(12)),
              child: Row(children: [
                Icon(online ? Icons.wifi : Icons.wifi_off, color: Colors.white),
                const SizedBox(width: 10),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(online ? 'You are Online' : 'You are Offline', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
                  Text(online ? 'Availability confirmed by server' : 'Go online when you are ready', style: const TextStyle(color: Color(0xFFD1E5D8), fontSize: 10)),
                ])),
                if (busy) const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                else Switch(value: online, onChanged: _setOnline, activeThumbColor: Colors.white, activeTrackColor: const Color(0xFF5CD99B)),
              ]),
            ),
          ]),
        ),
        const SizedBox(height: 18),
        Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: const Color(0xFFEAF7EF), borderRadius: BorderRadius.circular(12)), child: const Row(children: [
          Icon(Icons.verified_user_outlined, color: Color(0xFF079957)),
          SizedBox(width: 9),
          Expanded(child: Text('Your account is approved and active. Server checks are applied whenever you change availability.', style: TextStyle(fontSize: 11, color: Color(0xFF246344), fontWeight: FontWeight.w600))),
        ])),
        const SizedBox(height: 18),
        DriverAttendancePerformancePanel(),
      ]),
      ListView(padding: const EdgeInsets.all(16), children: const [DriverScheduledRidesPanel()]),
      ListView(padding: const EdgeInsets.all(16), children: const [
        DriverEarningsPanel(),
        DriverEarningsStatementPanel(),
        DriverPayoutHistoryPanel(),
      ]),
      ListView(padding: const EdgeInsets.all(16), children: const [
        DriverPayoutProfilePanel(),
        DriverNotificationCentre(),
      ]),
    ])),
    bottomNavigationBar: NavigationBar(selectedIndex: tab, onDestinationSelected: (v) => setState(() => tab = v), destinations: const [
      NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Home'),
      NavigationDestination(icon: Icon(Icons.route_outlined), label: 'Trips'),
      NavigationDestination(icon: Icon(Icons.account_balance_wallet_outlined), label: 'Earnings'),
      NavigationDestination(icon: Icon(Icons.person_outline), label: 'Profile'),
    ]),
  );
}
