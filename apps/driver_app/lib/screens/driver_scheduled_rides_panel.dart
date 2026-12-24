import 'dart:async';
import 'package:flutter/material.dart';
import '../services/driver_ride_location_service.dart';
import '../services/driver_scheduled_ride_service.dart';
import '../services/driver_ride_lifecycle_service.dart';

class DriverScheduledRidesPanel extends StatefulWidget {
  const DriverScheduledRidesPanel({super.key});
  @override
  State<DriverScheduledRidesPanel> createState() => _DriverScheduledRidesPanelState();
}

class _DriverScheduledRidesPanelState extends State<DriverScheduledRidesPanel> {
  final service = DriverScheduledRideService();
  late Future<List<DriverScheduledRide>> rides;
  final Set<String> busy = {};
  final lifecycle = DriverRideLifecycleService();
  final locationService = DriverRideLocationService();
  final Map<String, TextEditingController> otpInputs = {};
  final Map<String, String> paymentMethods = {};

  Timer? _statusTimer;

  @override
  void dispose() {
    _statusTimer?.cancel();
    locationService.dispose();
    for (final controller in otpInputs.values) {
      controller.dispose();
    }
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    rides = service.loadAssigned();
    // Refresh assignment and ride state from the server while the panel is open.
    _statusTimer = Timer.periodic(const Duration(seconds: 15), (_) {
      if (mounted) refresh();
    });
  }

  void refresh() {
    if (!mounted) return;
    setState(() { rides = service.loadAssigned(); });
  }

  void _startLocationSharing(String rideId) {
    locationService.startForegroundSharing(rideId).catchError((error) {});
  }

  void _stopLocationSharing(String rideId) {
    locationService.stopSharing(rideId);
  }

  Future<void> respond(DriverScheduledRide ride, bool accept) async {
    if (busy.contains(ride.id)) return;
    setState(() => busy.add(ride.id));
    try {
      await service.respond(ride.id, accept: accept);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(accept ? 'Scheduled ride accepted.' : 'Scheduled ride declined.')));
      refresh();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Could not update assignment: $error')));
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  Future<void> cancelRide(DriverScheduledRide ride) async {
    final controller = TextEditingController();
    final reason = await showDialog<String>(context: context, builder: (dialogContext) => AlertDialog(
      title: const Text('Cancel assigned ride?'),
      content: TextField(controller: controller, maxLength: 500, minLines: 2, maxLines: 4, decoration: const InputDecoration(labelText: 'Reason for cancellation')),
      actions: [
        TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Go back')),
        FilledButton(onPressed: () => Navigator.pop(dialogContext, controller.text.trim()), child: const Text('Confirm')),
      ],
    ));
    controller.dispose();
    if (reason == null) return;
    if (reason.length < 3) { ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Please enter a cancellation reason.'))); return; }
    if (busy.contains(ride.id)) return;
    setState(() => busy.add(ride.id));
    try {
      _stopLocationSharing(ride.id);
      await lifecycle.cancelRide(ride.id, reason);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Ride cancelled. Admin review may follow.')));
      refresh();
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Could not cancel ride: $error')));
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  Future<void> startRide(DriverScheduledRide ride) async {
    final otp = otpInputs[ride.id]?.text.trim() ?? '';
    if (!RegExp(r'^\\d{6}
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
    Row(children: [
      const Expanded(child: Text('Scheduled ride assignments', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
      IconButton(onPressed: refresh, icon: const Icon(Icons.refresh), tooltip: 'Refresh assignments'),
    ]),
    FutureBuilder<List<DriverScheduledRide>>(
      future: rides,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) return const Padding(padding: EdgeInsets.all(18), child: Center(child: CircularProgressIndicator()));
        if (snapshot.hasError) return Container(width: double.infinity, padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)), child: Text('Could not load assignments: ${snapshot.error}', style: const TextStyle(fontSize: 12)));
        final items = snapshot.data ?? const [];
        if (items.isEmpty) return Container(width: double.infinity, padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)), child: const Text('No scheduled rides assigned to you right now.', style: TextStyle(fontSize: 12, color: Colors.black54)));
        return Column(children: items.map((ride) => Container(
          width: double.infinity, margin: const EdgeInsets.only(bottom: 10), padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: const Color(0xFFE2EAE4))),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [const Icon(Icons.calendar_month, color: Color(0xFF079957)), const SizedBox(width: 8), Expanded(child: Text(ride.category.toUpperCase(), style: const TextStyle(fontWeight: FontWeight.w800))), if (ride.quotedFare != null) Text('₹${ride.quotedFare}', style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF079957)))]),
            const SizedBox(height: 9),
            Text(ride.scheduledAt?.toLocal().toString() ?? 'Pickup time unavailable', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            Text('Pickup: ${ride.pickup}', style: const TextStyle(fontSize: 12)),
            Text('Drop: ${ride.drop}', style: const TextStyle(fontSize: 12)),
            const SizedBox(height: 12),
            if (['driver_assigned', 'driver_accepted'].contains(ride.status))
              SizedBox(width: double.infinity, child: TextButton.icon(
                onPressed: busy.contains(ride.id) ? null : () => cancelRide(ride),
                icon: const Icon(Icons.cancel_outlined, color: Colors.red),
                label: const Text('Cancel assigned ride', style: TextStyle(color: Colors.red)),
              )),
            if (ride.status == 'driver_assigned') Row(children: [
              Expanded(child: OutlinedButton(onPressed: busy.contains(ride.id) ? null : () => respond(ride, false), child: const Text('Decline'))),
              const SizedBox(width: 10),
              Expanded(child: FilledButton(onPressed: busy.contains(ride.id) ? null : () => respond(ride, true), style: FilledButton.styleFrom(backgroundColor: const Color(0xFF079957)), child: busy.contains(ride.id) ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('Accept'))),
            ]),
            if (ride.status == 'driver_accepted') Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Ask the customer for the 6-digit ride start code.', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
              const SizedBox(height: 8),
              TextField(controller: otpInputs.putIfAbsent(ride.id, () => TextEditingController()), keyboardType: TextInputType.number, maxLength: 6, decoration: const InputDecoration(labelText: 'Customer start OTP', border: OutlineInputBorder(), counterText: '')),
              SizedBox(width: double.infinity, child: FilledButton(onPressed: busy.contains(ride.id) ? null : () => startRide(ride), child: const Text('Verify OTP & Start Ride'))),
            ]),
            if (ride.status == 'in_progress') Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Builder(builder: (context) { WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) _startLocationSharing(ride.id); }); return const Text('Sharing GPS location while Kokan Rides is open.', style: TextStyle(fontSize: 11, color: Color(0xFF079957))); }),
              const Text('Ride is in progress.', style: TextStyle(fontWeight: FontWeight.w700, color: Color(0xFF079957))),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(value: paymentMethods[ride.id] ?? 'cash', decoration: const InputDecoration(labelText: 'Payment method', border: OutlineInputBorder()), items: const [DropdownMenuItem(value: 'cash', child: Text('Cash')), DropdownMenuItem(value: 'upi', child: Text('UPI'))], onChanged: (value) { if (value != null) setState(() => paymentMethods[ride.id] = value); }),
              const SizedBox(height: 8),
              SizedBox(width: double.infinity, child: FilledButton(onPressed: busy.contains(ride.id) ? null : () => completeRide(ride), child: const Text('Complete Ride'))),
            ]),
          ]),
        )).toList());
      },
    ),
  ]);
}
).hasMatch(otp)) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Enter the six-digit code from the customer.')));
      return;
    }
    setState(() => busy.add(ride.id));
    try {
      await lifecycle.startRide(ride.id, otp);
      if (!mounted) return;
      otpInputs[ride.id]?.clear();
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Ride started successfully.')));
      _startLocationSharing(ride.id);
      refresh();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Could not start ride: $error')));
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  Future<void> completeRide(DriverScheduledRide ride) async {
    final method = paymentMethods[ride.id] ?? 'cash';
    final confirm = await showDialog<bool>(context: context, builder: (context) => AlertDialog(
      title: const Text('Complete this ride?'),
      content: Text('Mark the ride complete and record $method as the expected payment method? Payment will remain pending until verified.'),
      actions: [TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Complete ride'))],
    ));
    if (confirm != true || !mounted) return;
    setState(() => busy.add(ride.id));
    try {
      final result = await lifecycle.completeRide(ride.id, paymentMethod: method);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Ride completed. Fare ₹${result['finalFare']} recorded; payment pending.')));
      _stopLocationSharing(ride.id);
      refresh();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Could not complete ride: $error')));
    } finally { if (mounted) setState(() => busy.remove(ride.id)); }
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
    Row(children: [
      const Expanded(child: Text('Scheduled ride assignments', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
      IconButton(onPressed: refresh, icon: const Icon(Icons.refresh), tooltip: 'Refresh assignments'),
    ]),
    FutureBuilder<List<DriverScheduledRide>>(
      future: rides,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) return const Padding(padding: EdgeInsets.all(18), child: Center(child: CircularProgressIndicator()));
        if (snapshot.hasError) return Container(width: double.infinity, padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)), child: Text('Could not load assignments: ${snapshot.error}', style: const TextStyle(fontSize: 12)));
        final items = snapshot.data ?? const [];
        if (items.isEmpty) return Container(width: double.infinity, padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)), child: const Text('No scheduled rides assigned to you right now.', style: TextStyle(fontSize: 12, color: Colors.black54)));
        return Column(children: items.map((ride) => Container(
          width: double.infinity, margin: const EdgeInsets.only(bottom: 10), padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: const Color(0xFFE2EAE4))),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [const Icon(Icons.calendar_month, color: Color(0xFF079957)), const SizedBox(width: 8), Expanded(child: Text(ride.category.toUpperCase(), style: const TextStyle(fontWeight: FontWeight.w800))), if (ride.quotedFare != null) Text('₹${ride.quotedFare}', style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF079957)))]),
            const SizedBox(height: 9),
            Text(ride.scheduledAt?.toLocal().toString() ?? 'Pickup time unavailable', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            Text('Pickup: ${ride.pickup}', style: const TextStyle(fontSize: 12)),
            Text('Drop: ${ride.drop}', style: const TextStyle(fontSize: 12)),
            const SizedBox(height: 12),
            Row(children: [
              Expanded(child: OutlinedButton(onPressed: busy.contains(ride.id) ? null : () => respond(ride, false), child: const Text('Decline'))),
              const SizedBox(width: 10),
              Expanded(child: FilledButton(onPressed: busy.contains(ride.id) ? null : () => respond(ride, true), style: FilledButton.styleFrom(backgroundColor: const Color(0xFF079957)), child: busy.contains(ride.id) ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('Accept'))),
            ]),
          ]),
        )).toList());
      },
    ),
  ]);
}
