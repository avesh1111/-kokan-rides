import 'package:cloud_functions/cloud_functions.dart';

class DriverRideLifecycleService {
  DriverRideLifecycleService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseFunctions _functions;

  Future<void> cancelRide(String rideId, String reason) async {
    await _functions.httpsCallable('cancelMyRide').call({
      'rideId': rideId, 'reason': reason, 'actorRole': 'driver',
    });
  }

  Future<void> startRide(String rideId, String otp) async {
    await _functions.httpsCallable('startRideWithOtp').call({'rideId': rideId, 'otp': otp});
  }

  Future<Map<String, dynamic>> completeRide(String rideId, {required String paymentMethod}) async {
    final result = await _functions.httpsCallable('completeMyRide').call<Map<String, dynamic>>({
      'rideId': rideId, 'paymentMethod': paymentMethod,
    });
    return result.data;
  }
}
