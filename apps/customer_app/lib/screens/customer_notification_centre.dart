import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

class CustomerNotificationCentre extends StatefulWidget {
  const CustomerNotificationCentre({super.key});
  @override
  State<CustomerNotificationCentre> createState() => _CustomerNotificationCentreState();
}
class _CustomerNotificationCentreState extends State<CustomerNotificationCentre> {
  late Future<List<dynamic>> _future;
  final Set<String> _marking = {};
  @override
  void initState() { super.initState(); _future = _load(); }
  Future<List<dynamic>> _load() async {
    final result = await FirebaseFunctions.instance.httpsCallable('listMyNotifications').call<Map<String, dynamic>>();
    return result.data['notifications'] as List? ?? [];
  }
  void _refresh() => setState(() => _future = _load());
  Future<void> _openNotification(Map d) async {
    final id = d['id']?.toString();
    if (id != null && id.isNotEmpty && d['isRead'] != true) {
      try {
        await FirebaseFunctions.instance.httpsCallable('markMyNotificationRead').call({'notificationId': id});
      } catch (_) {
        // Opening the related ride remains possible if read-state sync fails.
      }
    }
    if (!mounted) return;
    final rideId = d['rideId']?.toString();
    Navigator.of(context).pop(rideId != null && rideId.isNotEmpty ? rideId : null);
  }

  Future<void> _markRead(String id) async {
    if (_marking.contains(id)) return;
    setState(() => _marking.add(id));
    try {
      await FirebaseFunctions.instance.httpsCallable('markMyNotificationRead').call({'notificationId': id});
      _refresh();
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Could not update notification: $error')));
    } finally { if (mounted) setState(() => _marking.remove(id)); }
  }
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Notifications'), actions: [IconButton(onPressed: _refresh, icon: const Icon(Icons.refresh))]),
    body: FutureBuilder<List<dynamic>>(future: _future, builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) return const Center(child: CircularProgressIndicator());
      if (snapshot.hasError) return Center(child: Text('Notifications unavailable: ${snapshot.error}'));
      final rows = snapshot.data ?? [];
      if (rows.isEmpty) return const Center(child: Text('Your ride updates will appear here.'));
      return ListView.builder(padding: const EdgeInsets.all(12), itemCount: rows.length, itemBuilder: (context, index) {
        final d = rows[index] as Map;
        final id = d['id'].toString();
        final read = d['isRead'] == true;
        final millis = d['createdAt'] as num?;
        final date = millis == null ? '' : DateTime.fromMillisecondsSinceEpoch(millis.toInt()).toLocal().toString().substring(0, 16);
        return Card(child: ListTile(
          onTap: () => _openNotification(d),
          leading: Icon(read ? Icons.notifications_none : Icons.notifications_active, color: read ? Colors.grey : const Color(0xFF079957)),
          title: Text(d['title']?.toString() ?? 'Kokan Rides update', style: TextStyle(fontWeight: read ? FontWeight.normal : FontWeight.w800)),
          subtitle: Text('${d['body'] ?? ''}\n$date'),
          isThreeLine: true,
          trailing: d['rideId'] != null ? const Icon(Icons.chevron_right) : (read ? const Icon(Icons.done, color: Colors.grey) : TextButton(onPressed: _marking.contains(id) ? null : () => _markRead(id), child: Text(_marking.contains(id) ? '…' : 'Read'))),
        ));
      });
    }),
  );
}
