import 'package:cloud_functions/cloud_functions.dart';
import 'package:geolocator/geolocator.dart';

class DriverRideLocationService {
  DriverRideLocationService({FirebaseFunctions? functions})
      : _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseFunctions _functions;

  Future<void> publishCurrentPosition(String rideId) async {
    if (!await Geolocator.isLocationServiceEnabled()) {
      throw Exception('Please turn on Location Services.');
    }
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();
    if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
      throw Exception('Location permission is required while sharing an active ride.');
    }
    final position = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 15)),
    );
    await _functions.httpsCallable('updateMyActiveRideLocation').call({
      'rideId': rideId,
      'latitude': position.latitude,
      'longitude': position.longitude,
      'accuracy': position.accuracy,
    });
  }
}
