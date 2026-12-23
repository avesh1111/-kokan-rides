import 'package:flutter/material.dart';
import '../services/driver_scheduled_ride_service.dart';

class DriverScheduledRidesPanel extends StatefulWidget {
  const DriverScheduledRidesPanel({super.key});
  @override
  State<DriverScheduledRidesPanel> createState() => _DriverScheduledRidesPanelState();
}

class _DriverScheduledRidesPanelState extends State<DriverScheduledRidesPanel> {
  final service = DriverScheduledRideService();
  late Future<List<DriverScheduledRide>> rides;
  final Set<String> busy = {};

  @override
  void initState() { super.initState(); rides = service.loadAssigned(); }
  void refresh() => setState(() { rides = service.loadAssigned(); });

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
