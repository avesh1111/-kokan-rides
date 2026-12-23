import 'package:cloud_functions/cloud_functions.dart';

class RideFareConfig {
  const RideFareConfig({
    required this.category,
    required this.baseFare,
    required this.perKm,
    required this.perMinute,
    required this.minimumFare,
  });
  final String category;
  final double baseFare;
  final double perKm;
  final double perMinute;
  final double minimumFare;

  factory RideFareConfig.fromMap(Map<String, dynamic> map) => RideFareConfig(
    category: map['category'] as String,
    baseFare: (map['baseFare'] as num).toDouble(),
    perKm: (map['perKm'] as num).toDouble(),
    perMinute: (map['perMinute'] as num).toDouble(),
    minimumFare: (map['minimumFare'] as num).toDouble(),
  );
}

class FareConfigService {
  FareConfigService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseFunctions _functions;

  Future<Map<String, RideFareConfig>> loadPublished() async {
    final call = _functions.httpsCallable('getPublishedFareConfigs');
    final result = await call.call<Map<String, dynamic>>();
    final fares = result.data['fares'] as List<dynamic>? ?? const [];
    final parsed = <String, RideFareConfig>{};
    for (final item in fares) {
      if (item is Map) {
        final config = RideFareConfig.fromMap(Map<String, dynamic>.from(item));
        parsed[config.category] = config;
      }
    }
    return parsed;
  }
}
