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


class CustomerRideDriverDetails {
  const CustomerRideDriverDetails({required this.name, this.phone, this.vehicleNumber, this.vehicleModel, this.category, this.profilePhotoUrl, this.averageRating, this.ratingCount});
  final String name;
  final String? phone;
  final String? vehicleNumber;
  final String? vehicleModel;
  final String? category;
  final String? profilePhotoUrl;
  final double? averageRating;
  final int ratingCount;
}

class CustomerRideTrackingService {
  CustomerRideTrackingService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseFunctions _functions;

  Future<CustomerRideDriverDetails> getDriverDetails(String rideId) async {
    final result = await _functions.httpsCallable('getCustomerRideDriverDetails').call<Map<String, dynamic>>({'rideId': rideId});
    final data = result.data;
    return CustomerRideDriverDetails(
      name: data['name'] as String? ?? 'Kokan Rides Driver',
      phone: data['phone'] as String?,
      vehicleNumber: data['vehicleNumber'] as String?,
      vehicleModel: data['vehicleModel'] as String?,
      category: data['category'] as String?,
      profilePhotoUrl: data['profilePhotoUrl'] as String?,
      averageRating: (data['averageRating'] as num?)?.toDouble(),
      ratingCount: (data['ratingCount'] as num?)?.toInt() ?? 0,
    );
  }

  Future<String> submitSupportTicket({required String rideId, required String category, required String description}) async {
    final result = await _functions.httpsCallable('submitRideSupportTicket').call<Map<String, dynamic>>({
      'rideId': rideId, 'category': category, 'description': description,
    });
    return result.data['ticketId'] as String;
  }

  Future<void> submitReview({required String rideId, required int rating, required String comment}) async {
    await _functions.httpsCallable('submitCustomerRideReview').call({
      'rideId': rideId,
      'rating': rating,
      'comment': comment,
    });
  }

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

  /// Returns a user-facing freshness state without assuming a device clock
  /// is perfectly synchronized. The backend timestamp is compared to UTC now.
  String freshnessLabel({DateTime? now, Duration staleAfter = const Duration(seconds: 60)}) {
    if (!hasLocation || updatedAt == null) return 'Waiting for driver location';
    final age = (now ?? DateTime.now()).toUtc().millisecondsSinceEpoch - updatedAt!;
    if (age < -120000) return 'Location timestamp unavailable';
    if (age > staleAfter.inMilliseconds) return 'Location may be outdated';
    return 'Live location recently updated';
  }

  bool isFresh({DateTime? now, Duration staleAfter = const Duration(seconds: 60)}) {
    if (!hasLocation || updatedAt == null) return false;
    final age = (now ?? DateTime.now()).toUtc().millisecondsSinceEpoch - updatedAt!;
    return age >= -120000 && age <= staleAfter.inMilliseconds;
  }

  bool get isActiveRide => status == 'in_progress';
  bool get isTerminal => const {'completed', 'cancelled', 'rejected', 'expired'}.contains(status);
}
