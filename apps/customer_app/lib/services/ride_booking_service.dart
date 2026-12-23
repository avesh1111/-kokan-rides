import 'package:cloud_functions/cloud_functions.dart';

class RideBookingResult {
  const RideBookingResult({required this.rideId, required this.status, required this.bookingType});
  final String rideId;
  final String status;
  final String bookingType;
}

class RideBookingService {
  RideBookingService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseFunctions _functions;

  Future<RideBookingResult> createFromQuote(
    String quoteId, {
    String bookingType = 'now',
    DateTime? scheduledAt,
  }) async {
    if (bookingType == 'scheduled' && scheduledAt == null) {
      throw ArgumentError('Scheduled date and time are required.');
    }
    final callable = _functions.httpsCallable('createRideBooking');
    final response = await callable.call<Map<String, dynamic>>({
      'quoteId': quoteId,
      'bookingType': bookingType,
      if (scheduledAt != null) 'scheduledAt': scheduledAt.millisecondsSinceEpoch,
    });
    return RideBookingResult(
      rideId: response.data['rideId'] as String,
      status: response.data['status'] as String,
      bookingType: response.data['bookingType'] as String? ?? bookingType,
    );
  }
}
