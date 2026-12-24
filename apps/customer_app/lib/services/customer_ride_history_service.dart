import 'package:cloud_functions/cloud_functions.dart';

class CustomerRideRecord {
  const CustomerRideRecord({required this.id, required this.category, required this.bookingType, required this.pickup, required this.drop, required this.status, required this.paymentStatus, required this.driverAssigned, this.scheduledAt, this.quotedFare, this.finalFare, this.paymentMethod});
  final String id, category, bookingType, pickup, drop, status, paymentStatus;
  final bool driverAssigned;
  final DateTime? scheduledAt;
  final double? quotedFare, finalFare;
  final String? paymentMethod;

  factory CustomerRideRecord.fromMap(Map<String, dynamic> data) {
    String place(dynamic value) {
      if (value is! Map) return 'Location unavailable';
      final name = value['placeName'];
      if (name is String && name.isNotEmpty) return name;
      final lat = value['latitude'], lng = value['longitude'];
      if (lat is num && lng is num) return '${lat.toStringAsFixed(5)}, ${lng.toStringAsFixed(5)}';
      return 'Location unavailable';
    }
    double? amount(dynamic value) => value is num ? value.toDouble() : null;
    final scheduled = data['scheduledAt'];
    return CustomerRideRecord(
      id: data['id'] as String? ?? '', category: data['category'] as String? ?? '',
      bookingType: data['bookingType'] as String? ?? 'now', pickup: place(data['pickup']),
      drop: place(data['drop']), status: data['status'] as String? ?? 'unknown',
      paymentStatus: data['paymentStatus'] as String? ?? 'pending',
      paymentMethod: data['paymentMethod'] as String?, driverAssigned: data['driverAssigned'] == true,
      scheduledAt: scheduled is num ? DateTime.fromMillisecondsSinceEpoch(scheduled.toInt(), isUtc: true) : null,
      quotedFare: amount(data['quotedFare']), finalFare: amount(data['finalFare']),
    );
  }
}

class CustomerRideHistoryService {
  CustomerRideHistoryService({FirebaseFunctions? functions}) : _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseFunctions _functions;
  Future<List<CustomerRideRecord>> loadMyRides() async {
    final result = await _functions.httpsCallable('listMyRideBookings').call<Map<String, dynamic>>();
    final rows = result.data['rides'];
    if (rows is! List) return const [];
    return rows.whereType<Map>().map((row) => CustomerRideRecord.fromMap(Map<String, dynamic>.from(row))).toList();
  }
}
