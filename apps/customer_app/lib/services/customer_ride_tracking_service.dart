import 'package:cloud_functions/cloud_functions.dart';

class RideTrackingSnapshot {
  const RideTrackingSnapshot({required this.rideId, required this.status, this.driverUid, this.latitude, this.longitude, this.accuracy, this.updatedAt});
  final String rideId;
  final String status;
  final String? driverUid;
  final double? latitude;
  final double? longitude;
  final double? accuracy;
  final int? updatedAt;
  bool get hasLocation => latitude != null && longitude != null;
}

class CustomerRideTrackingService {
  CustomerRideTrackingService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseFunctions _functions;

  Future<RideTrackingSnapshot> getSnapshot(String rideId) async {
    final result = await _functions.httpsCallable('getCustomerRideTracking').call<Map<String, dynamic>>({'rideId': rideId});
    final data = result.data;
    final point = data['driverLocation'] as Map?;
    return RideTrackingSnapshot(
      rideId: data['rideId'] as String,
      status: data['status'] as String? ?? 'unknown',
      driverUid: data['driverUid'] as String?,
      latitude: (point?['latitude'] as num?)?.toDouble(),
      longitude: (point?['longitude'] as num?)?.toDouble(),
      accuracy: (point?['accuracy'] as num?)?.toDouble(),
      updatedAt: point?['updatedAt'] as int?,
    );
  }
}
