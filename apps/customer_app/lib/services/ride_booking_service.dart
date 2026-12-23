import 'package:cloud_functions/cloud_functions.dart';

class RideBookingResult {
  const RideBookingResult({required this.rideId, required this.status});
  final String rideId;
  final String status;
}

class RideBookingService {
  RideBookingService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseFunctions _functions;

  Future<RideBookingResult> createFromQuote(String quoteId) async {
    final callable = _functions.httpsCallable('createRideBooking');
    final response = await callable.call<Map<String, dynamic>>({'quoteId': quoteId});
    return RideBookingResult(
      rideId: response.data['rideId'] as String,
      status: response.data['status'] as String,
    );
  }
}
