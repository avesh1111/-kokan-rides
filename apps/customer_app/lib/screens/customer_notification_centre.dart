import 'dart:async';

import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

class CustomerNotificationCentre extends StatefulWidget {
  const CustomerNotificationCentre({super.key});

  @override
  State<CustomerNotificationCentre> createState() => _CustomerNotificationCentreState();
}

class _CustomerNotificationCentreState extends State<CustomerNotificationCentre>
    with WidgetsBindingObserver {
  late Future<List<dynamic>> _future;
  final Set<String> _marking = {};
  Timer? _refreshTimer;
  bool _refreshing = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _future = _load();
    _startRefreshTimer();
  }

  Future<List<dynamic>> _load() async {
    final result = await FirebaseFunctions.instance
        .httpsCallable('listMyNotifications')
        .call<Map<String, dynamic>>();
    return result.data['notifications'] as List? ?? [];
  }

  void _startRefreshTimer() {
    _refreshTimer?.cancel();
    _refreshTimer = Timer.periodic(
      const Duration(seconds: 30),
      (_) => _refresh(),
    );
  }

  Future<void> _refresh() async {
    if (!mounted || _refreshing) return;
    _refreshing = true;
    final request = _load();
    setState(() => _future = request);
    try {
      await request;
    } catch (_) {
      // FutureBuilder presents the error and the next refresh can retry.
    } finally {
      _refreshing = false;
      if (mounted) setState(() {});
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _refresh();
      _startRefreshTimer();
    } else {
      _refreshTimer?.cancel();
      _refreshTimer = null;
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _refreshTimer?.cancel();
    super.dispose();
  }

  Future<void> _openNotification(Map d) async {
    final id = d['id']?.toString();
    if (id != null && id.isNotEmpty && d['isRead'] != true) {
      try {
        await FirebaseFunctions.instance
            .httpsCallable('markMyNotificationRead')
            .call({'notificationId': id});
      } catch (_) {
        // Opening the related ride remains possible if read-state sync fails.
      }
    }
    if (!mounted) return;
    final rideId = d['rideId']?.toString();
    Navigator.of(context).pop(
      rideId != null && rideId.isNotEmpty ? rideId : null,
    );
  }

  Future<void> _markRead(String id) async {
    if (_marking.contains(id)) return;
    setState(() => _marking.add(id));
    try {
      await FirebaseFunctions.instance
          .httpsCallable('markMyNotificationRead')
          .call({'notificationId': id});
      _refresh();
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
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Notifications'),
      actions: [
        IconButton(
          onPressed: _refreshing ? null : _refresh,
          tooltip: 'Refresh notifications',
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: FutureBuilder<List<dynamic>>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text('Notifications unavailable: ' + snapshot.error.toString()),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: _refreshing ? null : _refresh,
                  child: const Text('Try again'),
                ),
              ],
            ),
          );
        }
        final rows = snapshot.data ?? [];
        if (rows.isEmpty) {
          return const Center(
            child: Text('Your ride updates will appear here.'),
          );
        }
        return ListView.builder(
          padding: const EdgeInsets.all(12),
          itemCount: rows.length,
          itemBuilder: (context, index) {
            final d = rows[index] as Map;
            final id = d['id']?.toString() ?? '';
            final read = d['isRead'] == true;
            final millis = d['createdAt'] as num?;
            final date = millis == null
                ? ''
                : DateTime.fromMillisecondsSinceEpoch(
                    millis.toInt(),
                  ).toLocal().toString().substring(0, 16);
            return Card(
              child: ListTile(
                onTap: () => _openNotification(d),
                leading: Icon(
                  read
                      ? Icons.notifications_none
                      : Icons.notifications_active,
                  color: read ? Colors.grey : const Color(0xFF079957),
                ),
                title: Text(
                  d['title']?.toString() ?? 'Kokan Rides update',
                  style: TextStyle(
                    fontWeight: read ? FontWeight.normal : FontWeight.w800,
                  ),
                ),
                subtitle: Text((d['body'] ?? '').toString() + '\n' + date),
                isThreeLine: true,
                trailing: d['rideId'] != null
                    ? const Icon(Icons.chevron_right)
                    : (read
                        ? const Icon(Icons.done, color: Colors.grey)
                        : TextButton(
                            onPressed: _marking.contains(id) || id.isEmpty
                                ? null
                                : () => _markRead(id),
                            child: Text(
                              _marking.contains(id) ? '…' : 'Read',
                            ),
                          )),
              ),
            );
          },
        );
      },
    ),
  );
}
