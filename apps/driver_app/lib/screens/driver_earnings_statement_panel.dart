import 'dart:io';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

class DriverEarningsStatementPanel extends StatefulWidget {
  const DriverEarningsStatementPanel({super.key});
  @override
  State<DriverEarningsStatementPanel> createState() => _DriverEarningsStatementPanelState();
}

class _DriverEarningsStatementPanelState extends State<DriverEarningsStatementPanel> {
  late Future<Map<String, dynamic>> _future;
  bool _exporting = false;
  @override
  void initState() { super.initState(); _future = _load(); }
  Future<Map<String, dynamic>> _load() async {
    final result = await FirebaseFunctions.instance.httpsCallable('getMyDriverEarningsStatement').call<Map<String, dynamic>>();
    return result.data;
  }
  void _refresh() => setState(() => _future = _load());
  String _money(dynamic value) => '₹${((value as num?)?.toDouble() ?? 0).toStringAsFixed(2)}';
  String _csv(String value) => '"${value.replaceAll('"', '""')}"';
  Future<void> _export(List rows) async {
    if (_exporting) return;
    setState(() => _exporting = true);
    try {
      final lines = <String>[
        'Ride ID,Date,Gross Fare,Platform Fee,Driver Earning,Payment Method,Payment Status,Payout Status,Payout Reference'
      ];
      for (final raw in rows) {
        final d = raw as Map;
        final millis = d['createdAt'] as num?;
        final date = millis == null ? '' : DateTime.fromMillisecondsSinceEpoch(millis.toInt()).toIso8601String();
        lines.add([
          _csv('${d['rideId'] ?? ''}'), _csv(date),
          (d['grossFare'] as num? ?? 0).toStringAsFixed(2),
          (d['platformFee'] as num? ?? 0).toStringAsFixed(2),
          (d['driverGrossEarning'] as num? ?? 0).toStringAsFixed(2),
          _csv('${d['paymentMethod'] ?? ''}'), _csv('${d['paymentStatus'] ?? ''}'),
          _csv('${d['payoutStatus'] ?? ''}'), _csv('${d['payoutReference'] ?? ''}')
        ].join(','));
      }
      final directory = await getTemporaryDirectory();
      final file = File('${directory.path}/kokan_rides_earnings_statement.csv');
      await file.writeAsString(lines.join('\n'));
      await Share.shareXFiles([XFile(file.path, mimeType: 'text/csv')], text: 'Kokan Rides earnings statement');
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Statement export failed: $error')));
    } finally { if (mounted) setState(() => _exporting = false); }
  }
  Widget _metric(String title, Map data) => Expanded(child: Container(
    padding: const EdgeInsets.all(10),
    decoration: BoxDecoration(color: const Color(0xFFF1F8F3), borderRadius: BorderRadius.circular(10)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(title, style: const TextStyle(fontSize: 10, color: Colors.black54)),
      const SizedBox(height: 4),
      Text(_money(data['recorded']), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: Color(0xFF087D49))),
      Text('${data['rides'] ?? 0} rides · Paid ${_money(data['paid'])}', style: const TextStyle(fontSize: 9, color: Colors.black54))
    ]),
  ));
  @override
  Widget build(BuildContext context) => Card(
    margin: const EdgeInsets.only(top: 14),
    elevation: 0,
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(15), side: const BorderSide(color: Color(0xFFE2EAE5))),
    child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [const Expanded(child: Text('Earnings statements', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800))), IconButton(onPressed: _refresh, icon: const Icon(Icons.refresh))]),
      FutureBuilder<Map<String, dynamic>>(future: _future, builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) return const Padding(padding: EdgeInsets.all(12), child: Center(child: CircularProgressIndicator()));
        if (snapshot.hasError) return Text('Statement unavailable: ${snapshot.error}', style: const TextStyle(color: Colors.red, fontSize: 11));
        final data = snapshot.data ?? {};
        final periods = data['periods'] as Map? ?? {};
        final week = periods['last7Days'] as Map? ?? {};
        final month = periods['last30Days'] as Map? ?? {};
        final rows = data['earnings'] as List? ?? [];
        return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [_metric('Last 7 days', week), const SizedBox(width: 8), _metric('Last 30 days', month)]),
          const SizedBox(height: 12),
          SizedBox(width: double.infinity, child: OutlinedButton.icon(
            onPressed: _exporting || rows.isEmpty ? null : () => _export(rows),
            icon: _exporting ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.download_outlined),
            label: Text(_exporting ? 'Preparing statement…' : 'Export CSV statement (${rows.length} records)')
          )),
          const Text('Statement contains the latest 500 available ledger records. Amounts are recorded earnings; payout status is not independent bank confirmation.', style: TextStyle(fontSize: 10, color: Colors.black54))
        ]);
      })
    ])),
  );
}
