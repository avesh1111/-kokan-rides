import 'dart:async';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

class DriverNotificationCentre extends StatefulWidget {
  const DriverNotificationCentre({super.key});
  @override
  State<DriverNotificationCentre> createState() => _DriverNotificationCentreState();
}

class _DriverNotificationCentreState extends State<DriverNotificationCentre> {
  late Future<List<dynamic>> _future;
  final Set<String> _marking = {};
  Timer? _timer;
  bool _refreshing = false;

  @override
  void initState() {
    super.initState();
    _future = _load();
    _timer = Timer.periodic(const Duration(seconds: 30), (_) => _refresh());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<List<dynamic>> _load() async {
    final result = await FirebaseFunctions.instance
        .httpsCallable('listMyNotifications')
        .call<Map<String, dynamic>>();
    return result.data['notifications'] as List? ?? [];
  }

  Future<void> _refresh() async {
    if (!mounted || _refreshing) return;
    _refreshing = true;
    final request = _load();
    setState(() => _future = request);
    try {
      await request;
    } catch (_) {
      // Keep the error visible; the next timer tick or manual retry can recover.
    } finally {
      _refreshing = false;
    }
  }

  Future<void> _markRead(String id) async {
    if (_marking.contains(id)) return;
    setState(() => _marking.add(id));
    try {
      await FirebaseFunctions.instance
          .httpsCallable('markMyNotificationRead')
          .call({'notificationId': id});
      await _refresh();
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not update notification: $error')),
        );
      }
    } finally {
      if (mounted) setState(() => _marking.remove(id));
    }
  }

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(top: 14),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: const Color(0xFFE2EAE4)),
    ),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        const Expanded(child: Text('Notification centre',
          style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
        IconButton(onPressed: _refreshing ? null : _refresh,
          icon: const Icon(Icons.refresh), tooltip: 'Refresh notifications'),
      ]),
      FutureBuilder<List<dynamic>>(future: _future, builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: Padding(padding: EdgeInsets.all(12),
            child: CircularProgressIndicator()));
        }
        if (snapshot.hasError) {
          return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Notifications unavailable: ${snapshot.error}',
              style: const TextStyle(color: Colors.red, fontSize: 11)),
            TextButton(onPressed: _refresh, child: const Text('Try again')),
          ]);
        }
        final rows = snapshot.data ?? [];
        final unread = rows.where((raw) =>
          raw is Map && raw['isRead'] != true).length;
        return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('$unread unread notification${unread == 1 ? '' : 's'}',
            style: const TextStyle(fontSize: 11, color: Colors.black54)),
          if (rows.isEmpty)
            const Padding(padding: EdgeInsets.only(top: 8),
              child: Text('Your ride and payout updates will appear here.',
                style: TextStyle(fontSize: 11, color: Colors.black54))),
          ...rows.map((raw) {
            final d = raw as Map;
            final id = d['id'].toString();
            final read = d['isRead'] == true;
            final millis = d['createdAt'] as num?;
            final date = millis == null ? '' :
              DateTime.fromMillisecondsSinceEpoch(millis.toInt())
                .toLocal().toString().substring(0, 16);
            return ListTile(
              contentPadding: EdgeInsets.zero,
              dense: true,
              leading: CircleAvatar(
                backgroundColor: read ? const Color(0xFFF0F2F1) :
                  const Color(0xFFE8F6ED),
                child: Icon(read ? Icons.notifications_none :
                  Icons.notifications_active,
                  color: read ? Colors.grey : const Color(0xFF07894F),
                  size: 19),
              ),
              title: Text(d['title']?.toString() ?? 'Kokan Rides update',
                style: TextStyle(fontSize: 12,
                  fontWeight: read ? FontWeight.w500 : FontWeight.w800)),
              subtitle: Text('${d['body'] ?? ''}\\n$date',
                style: const TextStyle(fontSize: 10)),
              isThreeLine: true,
              trailing: read
                ? const Icon(Icons.done, size: 17, color: Colors.grey)
                : TextButton(
                    onPressed: _marking.contains(id) ? null : () => _markRead(id),
                    child: Text(_marking.contains(id) ? '…' : 'Read',
                      style: const TextStyle(fontSize: 11))),
            );
          }),
        ]);
      }),
    ]),
  );
}
