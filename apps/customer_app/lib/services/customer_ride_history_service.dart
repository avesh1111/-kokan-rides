import 'package:cloud_functions/cloud_functions.dart';

class CustomerRideRecord {
  const CustomerRideRecord({required this.id, required this.category, required this.bookingType, required this.status, required this.pickup, required this.drop, required this.scheduledAt, required this.createdAt, required this.quotedFare, required this.finalFare, required this.paymentStatus, required this.paymentMethod, required this.driverAssigned});
  final String id, category, bookingType, status, pickup, drop, paymentStatus;
  final DateTime? scheduledAt, createdAt;
  final num? quotedFare, finalFare;
  final String? paymentMethod;
  final bool driverAssigned;
}

class CustomerRideHistoryService {
  CustomerRideHistoryService({FirebaseFunctions? functions}) : _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseFunctions _functions;

  Future<List<CustomerRideRecord>> loadMyRides() async {
    final response = await _functions.httpsCallable('listMyRideBookings').call<Map<String, dynamic>>();
    final raw = response.data['rides'] as List<dynamic>? ?? const [];
    String label(dynamic value) {
      if (value is! Map) return 'Location unavailable';
      final p = Map<String, dynamic>.from(value);
      if (p['placeName'] is String && (p['placeName'] as String).isNotEmpty) return p['placeName'] as String;
      if (p['latitude'] is num && p['longitude'] is num) return '${(p['latitude'] as num).toStringAsFixed(4)}, ${(p['longitude'] as num).toStringAsFixed(4)}';
      return 'Location unavailable';
    }
    DateTime? date(dynamic value) => value is num ? DateTime.fromMillisecondsSinceEpoch(value.toInt()) : null;
    return raw.map((item) {
      final row = Map<String, dynamic>.from(item as Map);
      return CustomerRideRecord(
        id: row['id'] as String,
        category: row['category'] as String? ?? '',
        bookingType: row['bookingType'] as String? ?? 'now',
        status: row['status'] as String? ?? 'unknown',
        pickup: label(row['pickup']), drop: label(row['drop']),
        scheduledAt: date(row['scheduledAt']), createdAt: date(row['createdAt']),
        quotedFare: row['quotedFare'] as num?, finalFare: row['finalFare'] as num?,
        paymentStatus: row['paymentStatus'] as String? ?? 'pending',
        paymentMethod: row['paymentMethod'] as String?,
        driverAssigned: row['driverAssigned'] == true,
      );
    }).toList();
  }
}
