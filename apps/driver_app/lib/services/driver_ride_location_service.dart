import 'dart:async';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:geolocator/geolocator.dart';

/// Ride-scoped foreground location publisher.
///
/// This stream deliberately runs only while the active ride screen is alive.
/// Android/iOS background tracking requires native platform configuration and
/// a foreground-service/background-location permission flow; it is not claimed
/// or silently enabled by this service.
class DriverRideLocationService {
  DriverRideLocationService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;
  final Map<String, StreamSubscription<Position>> _subscriptions = {};
  final Map<String, DateTime> _lastSentAt = {};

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
      throw Exception('Allow location access while using the app to share an active ride.');
    }
  }

  Future<void> publishCurrentPosition(String rideId) async {
    await _ensureForegroundPermission();
    final position = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(
        accuracy: LocationAccuracy.high,
        timeLimit: Duration(seconds: 15),
      ),
    );
    await _publish(rideId, position);
  }

  Future<void> startForegroundSharing(String rideId) async {
    if (_subscriptions.containsKey(rideId)) return;
    await _ensureForegroundPermission();
    final settings = const LocationSettings(
      accuracy: LocationAccuracy.high,
      distanceFilter: 15,
    );
    final subscription = Geolocator.getPositionStream(
      locationSettings: settings,
    ).listen((position) {
      final previous = _lastSentAt[rideId];
      final now = DateTime.now();
      if (previous != null && now.difference(previous) < const Duration(seconds: 10)) {
        return;
      }
      _lastSentAt[rideId] = now;
      _publish(rideId, position).catchError((_) {});
    }, onError: (_) {});
    _subscriptions[rideId] = subscription;
    await publishCurrentPosition(rideId);
  }

  Future<void> _publish(String rideId, Position position) async {
    await _functions.httpsCallable('updateMyActiveRideLocation').call({
      'rideId': rideId,
      'latitude': position.latitude,
      'longitude': position.longitude,
      'accuracy': position.accuracy,
    });
  }

  Future<void> stopSharing(String rideId) async {
    await _subscriptions.remove(rideId)?.cancel();
    _lastSentAt.remove(rideId);
  }

  Future<void> dispose() async {
    final subscriptions = _subscriptions.values.toList();
    _subscriptions.clear();
    _lastSentAt.clear();
    for (final subscription in subscriptions) {
      await subscription.cancel();
    }
  }
}
