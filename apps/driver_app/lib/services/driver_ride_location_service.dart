import 'dart:async';

import 'package:cloud_functions/cloud_functions.dart';
import 'package:geolocator/geolocator.dart';

/// Ride-scoped foreground location publisher.
///
/// Location is uploaded only after the initial fix succeeds. The backend is
/// authoritative and accepts updates only while this driver’s ride is
/// in_progress. This service does not implement background tracking.
class DriverRideLocationService {
  DriverRideLocationService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;
  final Map<String, StreamSubscription<Position>> _subscriptions = {};
  final Map<String, DateTime> _lastSentAt = {};
  final Set<String> _publishing = {};
  final Set<String> _starting = {};
  bool _disposed = false;

  Future<void> _ensureForegroundPermission() async {
    if (!await Geolocator.isLocationServiceEnabled()) {
      throw Exception('Please turn on Location Services.');
    }
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.denied ||
        permission == LocationPermission.deniedForever ||
        permission == LocationPermission.unableToDetermine) {
      throw Exception(
        'Allow location access while using the app to share an active ride.',
      );
    }
  }

  Future<void> publishCurrentPosition(String rideId) async {
    if (_disposed) throw StateError('Location service has been disposed.');
    await _ensureForegroundPermission();
    final position = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(
        accuracy: LocationAccuracy.high,
        timeLimit: Duration(seconds: 15),
      ),
    );
    if (_disposed) throw StateError('Location service has been disposed.');
    await _publish(rideId, position);
  }

  Future<void> startForegroundSharing(String rideId) async {
    if (_disposed) throw StateError('Location service has been disposed.');
    if (rideId.trim().isEmpty) {
      throw ArgumentError.value(rideId, 'rideId', 'Ride ID is required.');
    }
    if (_subscriptions.containsKey(rideId) || !_starting.add(rideId)) return;

    try {
      await _ensureForegroundPermission();

      // Confirm the ride is still active on the server before opening a stream.
      // A completed/cancelled/unassigned ride is rejected by the callable.
      await publishCurrentPosition(rideId);

      // The owner may dispose this service while the initial GPS fix is pending.
      if (_disposed || _subscriptions.containsKey(rideId)) return;

      final subscription = Geolocator.getPositionStream(
      locationSettings: const LocationSettings(
        accuracy: LocationAccuracy.high,
        distanceFilter: 15,
      ),
    ).listen(
      (position) {
        final previous = _lastSentAt[rideId];
        final now = DateTime.now();
        if (previous != null &&
            now.difference(previous) < const Duration(seconds: 10)) {
          return;
        }
        if (_publishing.contains(rideId)) return;
        _publish(rideId, position).catchError((Object _) {
          // The backend rejects stale ride states. Stop this stream rather
          // than continuing to retry location uploads for an ended ride.
          stopSharing(rideId);
        });
      },
      onError: (Object _) {
        stopSharing(rideId);
      },
      cancelOnError: true,
    );
      _subscriptions[rideId] = subscription;
    } finally {
      _starting.remove(rideId);
    }
  }

  Future<void> _publish(String rideId, Position position) async {
    if (_disposed || _publishing.contains(rideId)) return;
    _publishing.add(rideId);
    try {
      await _functions.httpsCallable('updateMyActiveRideLocation').call({
        'rideId': rideId,
        'latitude': position.latitude,
        'longitude': position.longitude,
        'accuracy': position.accuracy,
      });
      // Advance the throttle only after the server confirms the write.
      _lastSentAt[rideId] = DateTime.now();
    } finally {
      _publishing.remove(rideId);
    }
  }

  Future<void> stopSharing(String rideId) async {
    final subscription = _subscriptions.remove(rideId);
    await subscription?.cancel();
    _lastSentAt.remove(rideId);
  }

  Future<void> dispose() async {
    if (_disposed) return;
    _disposed = true;
    final subscriptions = _subscriptions.values.toList();
    _subscriptions.clear();
    _lastSentAt.clear();
    _publishing.clear();
    _starting.clear();
    for (final subscription in subscriptions) {
      await subscription.cancel();
    }
  }
}
