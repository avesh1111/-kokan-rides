import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/driver_ride_location_service.dart';
import '../services/driver_scheduled_ride_service.dart';
import '../services/driver_ride_lifecycle_service.dart';

class DriverScheduledRidesPanel extends StatefulWidget {
  const DriverScheduledRidesPanel({super.key});
  @override
  State<DriverScheduledRidesPanel> createState() => _DriverScheduledRidesPanelState();
}

class _DriverScheduledRidesPanelState extends State<DriverScheduledRidesPanel> with WidgetsBindingObserver {
  final service = DriverScheduledRideService();
  final lifecycle = DriverRideLifecycleService();
  final locationService = DriverRideLocationService();
  late Future<List<DriverScheduledRide>> rides;
  final Set<String> busy = {};
  final Map<String, TextEditingController> otpInputs = {};
  final Map<String, String> paymentMethods = {};
  Timer? _timer;
  bool _refreshing = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    rides = service.loadAssigned();
    _startPolling();
  }

  void _startPolling() {
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 15), (_) => refresh());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      refresh();
      _startPolling();
    } else {
      _timer?.cancel();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    locationService.dispose();
    for (final c in otpInputs.values) { c.dispose(); }
    super.dispose();
  }

  Future<void> refresh() async {
    if (!mounted || _refreshing) return;
    _refreshing = true;
    final request = service.loadAssigned();
    setState(() => rides = request);
    try {
      await request;
    } catch (_) {
      // FutureBuilder shows the error; a later refresh retries.
    } finally {
      _refreshing = false;
      if (mounted) setState(() {});
    }
  }

  void _startLocationSharing(String id) {
    locationService.startForegroundSharing(id).catchError((_) {});
  }

  Future<void> respond(DriverScheduledRide ride, bool accept) async {
    if (busy.contains(ride.id)) return;
    setState(() => busy.add(ride.id));
    try {
      await service.respond(ride.id, accept: accept);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text(accept ? 'Scheduled ride accepted.' : 'Scheduled ride declined.')));
      await refresh();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Assignment could not be updated: $error')));
      await refresh();
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  Future<void> cancelRide(DriverScheduledRide ride) async {
    if (busy.contains(ride.id)) return;
    final c = TextEditingController();
    final reason = await showDialog<String>(context: context, builder: (ctx) => AlertDialog(
      title: const Text('Cancel assigned ride?'),
      content: TextField(controller: c, maxLength: 500, minLines: 2, maxLines: 4,
        decoration: const InputDecoration(labelText: 'Reason for cancellation')),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Go back')),
        FilledButton(onPressed: () => Navigator.pop(ctx, c.text.trim()),
          child: const Text('Confirm')),
      ],
    ));
    c.dispose();
    if (!mounted || reason == null) return;
    if (reason.length < 3) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter a cancellation reason.')));
      return;
    }
    setState(() => busy.add(ride.id));
    try {
      await lifecycle.cancelRide(ride.id, reason);
      locationService.stopSharing(ride.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Ride cancellation submitted.')));
      await refresh();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not cancel ride: $error')));
      await refresh();
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  Future<void> startRide(DriverScheduledRide ride) async {
    if (busy.contains(ride.id)) return;
    final otp = otpInputs[ride.id]?.text.trim() ?? '';
    if (!RegExp(r'^\\d{6}$').hasMatch(otp)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter the six-digit code from the customer.')));
      return;
    }
    setState(() => busy.add(ride.id));
    try {
      await lifecycle.startRide(ride.id, otp);
      if (!mounted) return;
      otpInputs[ride.id]?.clear();
      _startLocationSharing(ride.id);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Ride started successfully.')));
      await refresh();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not start ride: $error')));
      await refresh();
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  Future<void> completeRide(DriverScheduledRide ride) async {
    if (busy.contains(ride.id)) return;
    final method = paymentMethods[ride.id] ?? 'cash';
    final ok = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: const Text('Complete this ride?'),
      content: Text('Record $method as expected payment? Payment remains pending until verified.'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
        FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Complete ride')),
      ],
    ));
    if (!mounted || ok != true) return;
    setState(() => busy.add(ride.id));
    try {
      final result = await lifecycle.completeRide(ride.id, paymentMethod: method);
      locationService.stopSharing(ride.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text('Ride completed. Fare ₹${result['finalFare']} recorded; payment pending.')));
      await refresh();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not complete ride: $error')));
      await refresh();
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  Widget _card(DriverScheduledRide ride) {
    final working = busy.contains(ride.id);
    return Card(child: Padding(padding: const EdgeInsets.all(14), child: Column(
      crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Icon(Icons.calendar_month, color: Color(0xFF079957)),
          const SizedBox(width: 8),
          Expanded(child: Text(ride.category.toUpperCase(),
            style: const TextStyle(fontWeight: FontWeight.w800))),
          if (ride.quotedFare != null) Text('₹${ride.quotedFare}',
            style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF079957))),
        ]),
        const SizedBox(height: 8),
        Text(ride.scheduledAt?.toLocal().toString() ?? 'Pickup time unavailable'),
        Text('Pickup: ${ride.pickup}'),
        Text('Drop: ${ride.drop}'),
        const SizedBox(height: 8),
        Text('Status: ${ride.status}', style: const TextStyle(fontWeight: FontWeight.w700)),
        if (ride.status == 'driver_assigned') Row(children: [
          Expanded(child: OutlinedButton(
            onPressed: working ? null : () => respond(ride, false),
            child: const Text('Decline'))),
          const SizedBox(width: 8),
          Expanded(child: FilledButton(
            onPressed: working ? null : () => respond(ride, true),
            child: working ? const CircularProgressIndicator() : const Text('Accept'))),
        ]),
        if (ride.status == 'driver_accepted') ...[
          const Text('Ask the customer for the 6-digit ride start code.'),
          TextField(
            controller: otpInputs.putIfAbsent(ride.id, () => TextEditingController()),
            keyboardType: TextInputType.number,
            textInputAction: TextInputAction.done,
            maxLength: 6,
            inputFormatters: [
              FilteringTextInputFormatter.digitsOnly,
              LengthLimitingTextInputFormatter(6),
            ],
            decoration: const InputDecoration(
              labelText: 'Customer start OTP',
              counterText: '',
            ),
          ),
          SizedBox(width: double.infinity, child: FilledButton(
            onPressed: working ? null : () => startRide(ride),
            child: const Text('Verify OTP & Start Ride'))),
        ],
        if (ride.status == 'in_progress') ...[
          Builder(builder: (_) {
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) _startLocationSharing(ride.id);
            });
            return const Text('Sharing GPS while Kokan Rides is open.',
              style: TextStyle(color: Color(0xFF079957), fontSize: 11));
          }),
          DropdownButtonFormField<String>(
            value: paymentMethods[ride.id] ?? 'cash',
            decoration: const InputDecoration(labelText: 'Payment method'),
            items: const [
              DropdownMenuItem(value: 'cash', child: Text('Cash')),
              DropdownMenuItem(value: 'upi', child: Text('UPI')),
            ],
            onChanged: working ? null : (v) {
              if (v != null) setState(() => paymentMethods[ride.id] = v);
            }),
          SizedBox(width: double.infinity, child: FilledButton(
            onPressed: working ? null : () => completeRide(ride),
            child: const Text('Complete Ride'))),
        ],
        if (ride.status == 'driver_assigned' || ride.status == 'driver_accepted')
          Align(alignment: Alignment.centerRight, child: TextButton.icon(
            onPressed: working ? null : () => cancelRide(ride),
            icon: const Icon(Icons.cancel_outlined, color: Colors.red),
            label: const Text('Cancel assigned ride', style: TextStyle(color: Colors.red)))),
      ],
    )));
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        const Expanded(child: Text('Scheduled ride assignments',
          style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
        IconButton(onPressed: _refreshing ? null : refresh,
          icon: const Icon(Icons.refresh), tooltip: 'Refresh assignments'),
      ]),
      FutureBuilder<List<DriverScheduledRide>>(future: rides, builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Padding(padding: EdgeInsets.all(18),
            child: Center(child: CircularProgressIndicator()));
        }
        if (snapshot.hasError) return Column(children: [
          Text('Could not load assignments: ${snapshot.error}'),
          TextButton(onPressed: refresh, child: const Text('Try again')),
        ]);
        final items = snapshot.data ?? const <DriverScheduledRide>[];
        if (items.isEmpty) return const Padding(padding: EdgeInsets.all(16),
          child: Text('No scheduled rides assigned to you right now.'));
        return Column(children: items.map(_card).toList());
      }),
    ]);
}
).hasMatch(otp)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter the six-digit code from the customer.')));
      return;
    }
    setState(() => busy.add(ride.id));
    try {
      await lifecycle.startRide(ride.id, otp);
      if (!mounted) return;
      otpInputs[ride.id]?.clear();
      _startLocationSharing(ride.id);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Ride started successfully.')));
      await refresh();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not start ride: $error')));
      await refresh();
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  Future<void> completeRide(DriverScheduledRide ride) async {
    if (busy.contains(ride.id)) return;
    final method = paymentMethods[ride.id] ?? 'cash';
    final ok = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: const Text('Complete this ride?'),
      content: Text('Record $method as expected payment? Payment remains pending until verified.'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
        FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Complete ride')),
      ],
    ));
    if (!mounted || ok != true) return;
    setState(() => busy.add(ride.id));
    try {
      final result = await lifecycle.completeRide(ride.id, paymentMethod: method);
      locationService.stopSharing(ride.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text('Ride completed. Fare ₹${result['finalFare']} recorded; payment pending.')));
      await refresh();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not complete ride: $error')));
      await refresh();
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  Widget _card(DriverScheduledRide ride) {
    final working = busy.contains(ride.id);
    return Card(child: Padding(padding: const EdgeInsets.all(14), child: Column(
      crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Icon(Icons.calendar_month, color: Color(0xFF079957)),
          const SizedBox(width: 8),
          Expanded(child: Text(ride.category.toUpperCase(),
            style: const TextStyle(fontWeight: FontWeight.w800))),
          if (ride.quotedFare != null) Text('₹${ride.quotedFare}',
            style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF079957))),
        ]),
        const SizedBox(height: 8),
        Text(ride.scheduledAt?.toLocal().toString() ?? 'Pickup time unavailable'),
        Text('Pickup: ${ride.pickup}'),
        Text('Drop: ${ride.drop}'),
        const SizedBox(height: 8),
        Text('Status: ${ride.status}', style: const TextStyle(fontWeight: FontWeight.w700)),
        if (ride.status == 'driver_assigned') Row(children: [
          Expanded(child: OutlinedButton(
            onPressed: working ? null : () => respond(ride, false),
            child: const Text('Decline'))),
          const SizedBox(width: 8),
          Expanded(child: FilledButton(
            onPressed: working ? null : () => respond(ride, true),
            child: working ? const CircularProgressIndicator() : const Text('Accept'))),
        ]),
        if (ride.status == 'driver_accepted') ...[
          const Text('Ask the customer for the 6-digit ride start code.'),
          TextField(controller: otpInputs.putIfAbsent(ride.id, () => TextEditingController()),
            keyboardType: TextInputType.number, maxLength: 6,
            decoration: const InputDecoration(labelText: 'Customer start OTP', counterText: '')),
          SizedBox(width: double.infinity, child: FilledButton(
            onPressed: working ? null : () => startRide(ride),
            child: const Text('Verify OTP & Start Ride'))),
        ],
        if (ride.status == 'in_progress') ...[
          Builder(builder: (_) {
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) _startLocationSharing(ride.id);
            });
            return const Text('Sharing GPS while Kokan Rides is open.',
              style: TextStyle(color: Color(0xFF079957), fontSize: 11));
          }),
          DropdownButtonFormField<String>(
            value: paymentMethods[ride.id] ?? 'cash',
            decoration: const InputDecoration(labelText: 'Payment method'),
            items: const [
              DropdownMenuItem(value: 'cash', child: Text('Cash')),
              DropdownMenuItem(value: 'upi', child: Text('UPI')),
            ],
            onChanged: working ? null : (v) {
              if (v != null) setState(() => paymentMethods[ride.id] = v);
            }),
          SizedBox(width: double.infinity, child: FilledButton(
            onPressed: working ? null : () => completeRide(ride),
            child: const Text('Complete Ride'))),
        ],
        if (ride.status == 'driver_assigned' || ride.status == 'driver_accepted')
          Align(alignment: Alignment.centerRight, child: TextButton.icon(
            onPressed: working ? null : () => cancelRide(ride),
            icon: const Icon(Icons.cancel_outlined, color: Colors.red),
            label: const Text('Cancel assigned ride', style: TextStyle(color: Colors.red)))),
      ],
    )));
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        const Expanded(child: Text('Scheduled ride assignments',
          style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
        IconButton(onPressed: _refreshing ? null : refresh,
          icon: const Icon(Icons.refresh), tooltip: 'Refresh assignments'),
      ]),
      FutureBuilder<List<DriverScheduledRide>>(future: rides, builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Padding(padding: EdgeInsets.all(18),
            child: Center(child: CircularProgressIndicator()));
        }
        if (snapshot.hasError) return Column(children: [
          Text('Could not load assignments: ${snapshot.error}'),
          TextButton(onPressed: refresh, child: const Text('Try again')),
        ]);
        final items = snapshot.data ?? const <DriverScheduledRide>[];
        if (items.isEmpty) return const Padding(padding: EdgeInsets.all(16),
          child: Text('No scheduled rides assigned to you right now.'));
        return Column(children: items.map(_card).toList());
      }),
    ]);
}
).hasMatch(otp)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter the six-digit code from the customer.')));
      return;
    }
    setState(() => busy.add(ride.id));
    try {
      await lifecycle.startRide(ride.id, otp);
      if (!mounted) return;
      otpInputs[ride.id]?.clear();
      _startLocationSharing(ride.id);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Ride started successfully.')));
      await refresh();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not start ride: $error')));
      await refresh();
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  Future<void> completeRide(DriverScheduledRide ride) async {
    if (busy.contains(ride.id)) return;
    final method = paymentMethods[ride.id] ?? 'cash';
    final ok = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: const Text('Complete this ride?'),
      content: Text('Record $method as expected payment? Payment remains pending until verified.'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
        FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Complete ride')),
      ],
    ));
    if (!mounted || ok != true) return;
    setState(() => busy.add(ride.id));
    try {
      final result = await lifecycle.completeRide(ride.id, paymentMethod: method);
      locationService.stopSharing(ride.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text('Ride completed. Fare ₹${result['finalFare']} recorded; payment pending.')));
      await refresh();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not complete ride: $error')));
      await refresh();
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  Widget _card(DriverScheduledRide ride) {
    final working = busy.contains(ride.id);
    return Card(child: Padding(padding: const EdgeInsets.all(14), child: Column(
      crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Icon(Icons.calendar_month, color: Color(0xFF079957)),
          const SizedBox(width: 8),
          Expanded(child: Text(ride.category.toUpperCase(),
            style: const TextStyle(fontWeight: FontWeight.w800))),
          if (ride.quotedFare != null) Text('₹${ride.quotedFare}',
            style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF079957))),
        ]),
        const SizedBox(height: 8),
        Text(ride.scheduledAt?.toLocal().toString() ?? 'Pickup time unavailable'),
        Text('Pickup: ${ride.pickup}'),
        Text('Drop: ${ride.drop}'),
        const SizedBox(height: 8),
        Text('Status: ${ride.status}', style: const TextStyle(fontWeight: FontWeight.w700)),
        if (ride.status == 'driver_assigned') Row(children: [
          Expanded(child: OutlinedButton(
            onPressed: working ? null : () => respond(ride, false),
            child: const Text('Decline'))),
          const SizedBox(width: 8),
          Expanded(child: FilledButton(
            onPressed: working ? null : () => respond(ride, true),
            child: working ? const CircularProgressIndicator() : const Text('Accept'))),
        ]),
        if (ride.status == 'driver_accepted') ...[
          const Text('Ask the customer for the 6-digit ride start code.'),
          TextField(controller: otpInputs.putIfAbsent(ride.id, () => TextEditingController()),
            keyboardType: TextInputType.number, maxLength: 6,
            decoration: const InputDecoration(labelText: 'Customer start OTP', counterText: '')),
          SizedBox(width: double.infinity, child: FilledButton(
            onPressed: working ? null : () => startRide(ride),
            child: const Text('Verify OTP & Start Ride'))),
        ],
        if (ride.status == 'in_progress') ...[
          Builder(builder: (_) {
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) _startLocationSharing(ride.id);
            });
            return const Text('Sharing GPS while Kokan Rides is open.',
              style: TextStyle(color: Color(0xFF079957), fontSize: 11));
          }),
          DropdownButtonFormField<String>(
            value: paymentMethods[ride.id] ?? 'cash',
            decoration: const InputDecoration(labelText: 'Payment method'),
            items: const [
              DropdownMenuItem(value: 'cash', child: Text('Cash')),
              DropdownMenuItem(value: 'upi', child: Text('UPI')),
            ],
            onChanged: working ? null : (v) {
              if (v != null) setState(() => paymentMethods[ride.id] = v);
            }),
          SizedBox(width: double.infinity, child: FilledButton(
            onPressed: working ? null : () => completeRide(ride),
            child: const Text('Complete Ride'))),
        ],
        if (ride.status == 'driver_assigned' || ride.status == 'driver_accepted')
          Align(alignment: Alignment.centerRight, child: TextButton.icon(
            onPressed: working ? null : () => cancelRide(ride),
            icon: const Icon(Icons.cancel_outlined, color: Colors.red),
            label: const Text('Cancel assigned ride', style: TextStyle(color: Colors.red)))),
      ],
    )));
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        const Expanded(child: Text('Scheduled ride assignments',
          style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
        IconButton(onPressed: _refreshing ? null : refresh,
          icon: const Icon(Icons.refresh), tooltip: 'Refresh assignments'),
      ]),
      FutureBuilder<List<DriverScheduledRide>>(future: rides, builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Padding(padding: EdgeInsets.all(18),
            child: Center(child: CircularProgressIndicator()));
        }
        if (snapshot.hasError) return Column(children: [
          Text('Could not load assignments: ${snapshot.error}'),
          TextButton(onPressed: refresh, child: const Text('Try again')),
        ]);
        final items = snapshot.data ?? const <DriverScheduledRide>[];
        if (items.isEmpty) return const Padding(padding: EdgeInsets.all(16),
          child: Text('No scheduled rides assigned to you right now.'));
        return Column(children: items.map(_card).toList());
      }),
    ]);
}
).hasMatch(otp)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter the six-digit code from the customer.')));
      return;
    }
    setState(() => busy.add(ride.id));
    try {
      await lifecycle.startRide(ride.id, otp);
      if (!mounted) return;
      otpInputs[ride.id]?.clear();
      _startLocationSharing(ride.id);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Ride started successfully.')));
      await refresh();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not start ride: $error')));
      await refresh();
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  Future<void> completeRide(DriverScheduledRide ride) async {
    if (busy.contains(ride.id)) return;
    final method = paymentMethods[ride.id] ?? 'cash';
    final ok = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: const Text('Complete this ride?'),
      content: Text('Record $method as expected payment? Payment remains pending until verified.'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
        FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Complete ride')),
      ],
    ));
    if (!mounted || ok != true) return;
    setState(() => busy.add(ride.id));
    try {
      final result = await lifecycle.completeRide(ride.id, paymentMethod: method);
      locationService.stopSharing(ride.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text('Ride completed. Fare ₹${result['finalFare']} recorded; payment pending.')));
      await refresh();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not complete ride: $error')));
      await refresh();
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  Widget _card(DriverScheduledRide ride) {
    final working = busy.contains(ride.id);
    return Card(child: Padding(padding: const EdgeInsets.all(14), child: Column(
      crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Icon(Icons.calendar_month, color: Color(0xFF079957)),
          const SizedBox(width: 8),
          Expanded(child: Text(ride.category.toUpperCase(),
            style: const TextStyle(fontWeight: FontWeight.w800))),
          if (ride.quotedFare != null) Text('₹${ride.quotedFare}',
            style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF079957))),
        ]),
        const SizedBox(height: 8),
        Text(ride.scheduledAt?.toLocal().toString() ?? 'Pickup time unavailable'),
        Text('Pickup: ${ride.pickup}'),
        Text('Drop: ${ride.drop}'),
        const SizedBox(height: 8),
        Text('Status: ${ride.status}', style: const TextStyle(fontWeight: FontWeight.w700)),
        if (ride.status == 'driver_assigned') Row(children: [
          Expanded(child: OutlinedButton(
            onPressed: working ? null : () => respond(ride, false),
            child: const Text('Decline'))),
          const SizedBox(width: 8),
          Expanded(child: FilledButton(
            onPressed: working ? null : () => respond(ride, true),
            child: working ? const CircularProgressIndicator() : const Text('Accept'))),
        ]),
        if (ride.status == 'driver_accepted') ...[
          const Text('Ask the customer for the 6-digit ride start code.'),
          TextField(controller: otpInputs.putIfAbsent(ride.id, () => TextEditingController()),
            keyboardType: TextInputType.number, maxLength: 6,
            decoration: const InputDecoration(labelText: 'Customer start OTP', counterText: '')),
          SizedBox(width: double.infinity, child: FilledButton(
            onPressed: working ? null : () => startRide(ride),
            child: const Text('Verify OTP & Start Ride'))),
        ],
        if (ride.status == 'in_progress') ...[
          Builder(builder: (_) {
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) _startLocationSharing(ride.id);
            });
            return const Text('Sharing GPS while Kokan Rides is open.',
              style: TextStyle(color: Color(0xFF079957), fontSize: 11));
          }),
          DropdownButtonFormField<String>(
            value: paymentMethods[ride.id] ?? 'cash',
            decoration: const InputDecoration(labelText: 'Payment method'),
            items: const [
              DropdownMenuItem(value: 'cash', child: Text('Cash')),
              DropdownMenuItem(value: 'upi', child: Text('UPI')),
            ],
            onChanged: working ? null : (v) {
              if (v != null) setState(() => paymentMethods[ride.id] = v);
            }),
          SizedBox(width: double.infinity, child: FilledButton(
            onPressed: working ? null : () => completeRide(ride),
            child: const Text('Complete Ride'))),
        ],
        if (ride.status == 'driver_assigned' || ride.status == 'driver_accepted')
          Align(alignment: Alignment.centerRight, child: TextButton.icon(
            onPressed: working ? null : () => cancelRide(ride),
            icon: const Icon(Icons.cancel_outlined, color: Colors.red),
            label: const Text('Cancel assigned ride', style: TextStyle(color: Colors.red)))),
      ],
    )));
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        const Expanded(child: Text('Scheduled ride assignments',
          style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
        IconButton(onPressed: _refreshing ? null : refresh,
          icon: const Icon(Icons.refresh), tooltip: 'Refresh assignments'),
      ]),
      FutureBuilder<List<DriverScheduledRide>>(future: rides, builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Padding(padding: EdgeInsets.all(18),
            child: Center(child: CircularProgressIndicator()));
        }
        if (snapshot.hasError) return Column(children: [
          Text('Could not load assignments: ${snapshot.error}'),
          TextButton(onPressed: refresh, child: const Text('Try again')),
        ]);
        final items = snapshot.data ?? const <DriverScheduledRide>[];
        if (items.isEmpty) return const Padding(padding: EdgeInsets.all(16),
          child: Text('No scheduled rides assigned to you right now.'));
        return Column(children: items.map(_card).toList());
      }),
    ]);
}
