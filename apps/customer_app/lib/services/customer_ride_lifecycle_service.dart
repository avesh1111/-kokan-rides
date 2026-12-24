import 'package:cloud_functions/cloud_functions.dart';

class RideStartCode {
  const RideStartCode({required this.rideId, required this.otp});
  final String rideId;
  final String otp;
}

class CustomerRideLifecycleService {
  CustomerRideLifecycleService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseFunctions _functions;

  Future<Map<String, dynamic>> cancelRide(String rideId, String reason) async {
    final result = await _functions.httpsCallable('cancelMyRide').call<Map<String, dynamic>>({
      'rideId': rideId, 'reason': reason, 'actorRole': 'customer',
    });
    return result.data;
  }

  Future<RideStartCode> generateStartCode(String rideId) async {
    final result = await _functions.httpsCallable('getMyRideStartOtp').call<Map<String, dynamic>>({'rideId': rideId});
    return RideStartCode(rideId: result.data['rideId'] as String, otp: result.data['otp'] as String);
  }
}

