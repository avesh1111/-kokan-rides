import 'package:cloud_functions/cloud_functions.dart';

class RidePoint {
  const RidePoint({required this.latitude, required this.longitude});
  final double latitude;
  final double longitude;

  Map<String, double> toMap() => {
    'latitude': latitude,
    'longitude': longitude,
  };
}

class FareQuote {
  const FareQuote({
    required this.quoteId,
    required this.category,
    required this.distanceMeters,
    required this.durationSeconds,
    required this.fare,
    required this.currency,
    required this.expiresAt,
  });
  final String quoteId;
  final String category;
  final int distanceMeters;
  final int durationSeconds;
  final int fare;
  final String currency;
  final DateTime expiresAt;

  factory FareQuote.fromMap(Map<String, dynamic> map) => FareQuote(
    quoteId: map['quoteId'] as String,
    category: map['category'] as String,
    distanceMeters: (map['distanceMeters'] as num).toInt(),
    durationSeconds: (map['durationSeconds'] as num).toInt(),
    fare: (map['fare'] as num).toInt(),
    currency: map['currency'] as String? ?? 'INR',
    expiresAt: DateTime.fromMillisecondsSinceEpoch((map['expiresAt'] as num).toInt()),
  );

  bool get isExpired => DateTime.now().isAfter(expiresAt);
}

class FareQuoteService {
  FareQuoteService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseFunctions _functions;

  Future<FareQuote> createQuote({
    required String category,
    required RidePoint pickup,
    required RidePoint drop,
  }) async {
    final callable = _functions.httpsCallable('createFareQuote');
    final response = await callable.call<Map<String, dynamic>>({
      'category': category,
      'pickup': pickup.toMap(),
      'drop': drop.toMap(),
    });
    return FareQuote.fromMap(response.data);
  }
}
