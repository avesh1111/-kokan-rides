import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

class DriverPayoutHistoryPanel extends StatefulWidget {
  const DriverPayoutHistoryPanel({super.key});
  @override
  State<DriverPayoutHistoryPanel> createState() => _DriverPayoutHistoryPanelState();
}
class _DriverPayoutHistoryPanelState extends State<DriverPayoutHistoryPanel> {
  late Future<List<dynamic>> _future;
  @override
  void initState() { super.initState(); _future = _load(); }
  Future<List<dynamic>> _load() async {
    final result = await FirebaseFunctions.instance.httpsCallable('listMyDriverPayoutHistory').call<Map<String, dynamic>>();
    return result.data['payouts'] as List? ?? [];
  }
  void _refresh() => setState(() => _future = _load());
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(top: 14), padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: const Color(0xFFE2EAE4))),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [const Expanded(child: Text('Payout history', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16))), IconButton(onPressed: _refresh, icon: const Icon(Icons.refresh))]),
      FutureBuilder<List<dynamic>>(future: _future, builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) return const Center(child: Padding(padding: EdgeInsets.all(12), child: CircularProgressIndicator()));
        if (snapshot.hasError) return Text('Payout history unavailable: ${snapshot.error}', style: const TextStyle(color: Colors.red, fontSize: 11));
        final rows = snapshot.data ?? [];
        if (rows.isEmpty) return const Text('Completed payouts will appear here after Admin marks them paid.', style: TextStyle(fontSize: 11, color: Colors.black54));
        return Column(children: rows.map((raw) {
          final d = raw as Map;
          final millis = d['paidAt'] as num?;
          final date = millis == null ? 'Date unavailable' : DateTime.fromMillisecondsSinceEpoch(millis.toInt()).toLocal().toString().substring(0, 16);
          return ListTile(dense: true, contentPadding: EdgeInsets.zero, leading: const CircleAvatar(backgroundColor: Color(0xFFE8F6ED), child: Icon(Icons.check_circle, color: Color(0xFF07894F), size: 19)), title: Text('₹${((d['amount'] as num?)?.toDouble() ?? 0).toStringAsFixed(2)} · Ride ${d['rideId']}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800)), subtitle: Text('$date\nReference: ${d['payoutReference'] ?? 'Not provided'}', style: const TextStyle(fontSize: 10)), isThreeLine: true, trailing: const Text('PAID', style: TextStyle(color: Color(0xFF07894F), fontSize: 10, fontWeight: FontWeight.w900)));
        }).toList());
      })
    ]),
  );
}
