import 'package:cloud_functions/cloud_functions.dart';

class RidePlaceSuggestion {
  const RidePlaceSuggestion({required this.placeId, required this.name, required this.address, required this.latitude, required this.longitude, required this.isRailwayStation});
  final String placeId, name, address;
  final double latitude, longitude;
  final bool isRailwayStation;
}

class RidePlaceSearchService {
  RidePlaceSearchService({FirebaseFunctions? functions}) : _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseFunctions _functions;

  Future<List<RidePlaceSuggestion>> search(String query) async {
    final callable = _functions.httpsCallable('searchRidePlaces');
    final response = await callable.call<Map<String, dynamic>>({'query': query});
    final raw = (response.data['places'] as List<dynamic>? ?? const []);
    return raw.map((item) {
      final place = Map<String, dynamic>.from(item as Map);
      return RidePlaceSuggestion(
        placeId: place['placeId'] as String,
        name: place['name'] as String? ?? 'Place',
        address: place['address'] as String? ?? '',
        latitude: (place['latitude'] as num).toDouble(),
        longitude: (place['longitude'] as num).toDouble(),
        isRailwayStation: place['isRailwayStation'] == true,
      );
    }).toList();
  }
}
