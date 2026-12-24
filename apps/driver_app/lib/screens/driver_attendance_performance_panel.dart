import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

class DriverAttendancePerformancePanel extends StatefulWidget {
  const DriverAttendancePerformancePanel({super.key});
  @override
  State<DriverAttendancePerformancePanel> createState() => _DriverAttendancePerformancePanelState();
}

class _DriverAttendancePerformancePanelState extends State<DriverAttendancePerformancePanel> {
  late Future<Map<String, dynamic>> _future;
  @override
  void initState() { super.initState(); _future = _load(); }
  Future<Map<String, dynamic>> _load() async {
    final result = await FirebaseFunctions.instance.httpsCallable('getMyDriverPerformance').call<Map<String, dynamic>>();
    return result.data;
  }
  void _refresh() => setState(() => _future = _load());
  String _duration(dynamic value) {
    final seconds = value is num ? value.toInt() : 0;
    final hours = seconds ~/ 3600, minutes = (seconds % 3600) ~/ 60;
    return '${hours}h ${minutes}m';
  }
  @override
  Widget build(BuildContext context) => Card(
    margin: const EdgeInsets.only(bottom: 14),
    elevation: 0,
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: Color(0xFFE2EAE5))),
    child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [const Expanded(child: Text('Attendance & performance', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800))), IconButton(onPressed: _refresh, icon: const Icon(Icons.refresh))]),
      const Text('Online time is measured from your online/offline status sessions over the last 30 days.', style: TextStyle(fontSize: 11, color: Colors.black54)),
      const SizedBox(height: 12),
      FutureBuilder<Map<String, dynamic>>(future: _future, builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) return const Padding(padding: EdgeInsets.all(18), child: Center(child: CircularProgressIndicator()));
        if (snapshot.hasError) return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('Performance could not be loaded: ${snapshot.error}', style: const TextStyle(color: Colors.red, fontSize: 12)), TextButton(onPressed: _refresh, child: const Text('Try again'))]);
        final d = snapshot.data ?? {};
        final rating = d['averageRating'] as num?;
        return Column(children: [
          Row(children: [
            Expanded(child: _Metric(label: 'Online hours · 30 days', value: _duration(d['onlineSeconds30d']))),
            Expanded(child: _Metric(label: 'Online sessions', value: '${d['sessionCount30d'] ?? 0}')),
          ]),
          const Divider(height: 24),
          Row(children: [
            Expanded(child: _Metric(label: 'Completed rides recorded', value: '${d['completedRidesRecorded'] ?? 0}')),
            Expanded(child: _Metric(label: 'Customer rating', value: rating == null ? '—' : '${rating.toStringAsFixed(2)} / 5')),
          ]),
          const Divider(height: 24),
          Row(children: [
            Expanded(child: _Metric(label: 'Recorded earnings', value: '₹${(d['recordedEarnings'] as num? ?? 0).toStringAsFixed(2)}')),
            Expanded(child: _Metric(label: 'Paid out', value: '₹${(d['paidEarnings'] as num? ?? 0).toStringAsFixed(2)}')),
          ]),
          const SizedBox(height: 8),
          Text('${d['measurementNote'] ?? 'Metrics reflect records currently available.'}', style: const TextStyle(fontSize: 10, color: Colors.black54)),
        ]);
      }),
    ])),
  );
}

class _Metric extends StatelessWidget {
  const _Metric({required this.label, required this.value});
  final String label, value;
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
    Text(label, style: const TextStyle(fontSize: 10, color: Colors.black54)),
    const SizedBox(height: 3),
    Text(value, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: Color(0xFF087D49))),
  ]);
}
