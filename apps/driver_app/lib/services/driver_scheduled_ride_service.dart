import 'package:cloud_functions/cloud_functions.dart';

class DriverScheduledRide {
  const DriverScheduledRide({
    required this.id,
    required this.category,
    required this.pickup,
    required this.drop,
    required this.scheduledAt,
    required this.quotedFare,
    required this.status,
  });

  final String id, category;
  final String pickup, drop;
  final DateTime? scheduledAt;
  final num? quotedFare;
  final String status;

  bool get canRespond => status == 'driver_assigned';
  bool get isAccepted => status == 'driver_accepted';
  bool get isInProgress => status == 'in_progress';
}

class DriverScheduledRideService {
  DriverScheduledRideService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  String _locationLabel(dynamic value) {
    if (value is! Map) return 'Location unavailable';
    final point = Map<String, dynamic>.from(value);
    final name = point['placeName'];
    if (name is String && name.trim().isNotEmpty) return name.trim();

    final latitude = point['latitude'];
    final longitude = point['longitude'];
    if (latitude is num && longitude is num) {
      return '${latitude.toStringAsFixed(4)}, ${longitude.toStringAsFixed(4)}';
    }
    return 'Location unavailable';
  }

  DateTime? _date(dynamic value) {
    if (value is num && value.isFinite && value > 0) {
      return DateTime.fromMillisecondsSinceEpoch(value.toInt());
    }
    return null;
  }

  Future<List<DriverScheduledRide>> loadAssigned() async {
    final callable = _functions.httpsCallable(
      'listMyScheduledRideOffers',
      options: HttpsCallableOptions(timeout: const Duration(seconds: 25)),
    );
    final result = await callable.call<Map<String, dynamic>>();
    final raw = result.data['rides'];
    if (raw is! List) return const [];

    final byId = <String, DriverScheduledRide>{};
    for (final item in raw) {
      if (item is! Map) continue;
      final row = Map<String, dynamic>.from(item);
      final id = row['id'];
      if (id is! String || id.trim().isEmpty) continue;
      final status = row['status'];
      final fare = row['quotedFare'];
      byId[id] = DriverScheduledRide(
        id: id,
        category: row['category'] is String ? row['category'] as String : 'Ride',
        pickup: _locationLabel(row['pickup']),
        drop: _locationLabel(row['drop']),
        scheduledAt: _date(row['scheduledAt']),
        quotedFare: fare is num && fare.isFinite ? fare : null,
        status: status is String ? status : 'unknown',
      );
    }

    final rides = byId.values.toList()
      ..sort((a, b) {
        final aTime = a.scheduledAt?.millisecondsSinceEpoch ?? 0;
        final bTime = b.scheduledAt?.millisecondsSinceEpoch ?? 0;
        return aTime.compareTo(bTime);
      });
    return rides;
  }

  Future<void> respond(
    String rideId, {
    required bool accept,
    String reason = '',
  }) async {
    final callable = _functions.httpsCallable(
      'respondToScheduledRideAssignment',
      options: HttpsCallableOptions(timeout: const Duration(seconds: 25)),
    );
    await callable.call<Map<String, dynamic>>({
      'rideId': rideId,
      'decision': accept ? 'accept' : 'decline',
      'reason': reason,
    });
  }
}
