import 'package:cloud_functions/cloud_functions.dart';

class DriverScheduledRide {
  const DriverScheduledRide({required this.id, required this.category, required this.pickup, required this.drop, required this.scheduledAt, required this.quotedFare, required this.status});
  final String id, category;
  final String pickup, drop;
  final DateTime? scheduledAt;
  final num? quotedFare;
  final String status;
}

class DriverScheduledRideService {
  DriverScheduledRideService({FirebaseFunctions? functions}) : _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseFunctions _functions;

  Future<List<DriverScheduledRide>> loadAssigned() async {
    final result = await _functions.httpsCallable('listMyScheduledRideOffers').call<Map<String, dynamic>>();
    final raw = result.data['rides'] as List<dynamic>? ?? const [];
    return raw.map((item) {
      final row = Map<String, dynamic>.from(item as Map);
      String label(dynamic value) {
        if (value is! Map) return 'Location unavailable';
        final p = Map<String, dynamic>.from(value);
        if (p['placeName'] is String && (p['placeName'] as String).isNotEmpty) return p['placeName'] as String;
        if (p['latitude'] is num && p['longitude'] is num) return '${(p['latitude'] as num).toStringAsFixed(4)}, ${(p['longitude'] as num).toStringAsFixed(4)}';
        return 'Location unavailable';
      }
      final millis = row['scheduledAt'];
      return DriverScheduledRide(
        id: row['id'] as String,
        category: row['category'] as String? ?? '',
        pickup: label(row['pickup']),
        drop: label(row['drop']),
        scheduledAt: millis is num ? DateTime.fromMillisecondsSinceEpoch(millis.toInt()) : null,
        quotedFare: row['quotedFare'] as num?,
        status: row['status'] as String? ?? 'driver_assigned',
      );
    }).toList();
  }

  Future<void> respond(String rideId, {required bool accept, String reason = ''}) async {
    await _functions.httpsCallable('respondToScheduledRideAssignment').call({
      'rideId': rideId,
      'decision': accept ? 'accept' : 'decline',
      'reason': reason,
    });
  }
}
