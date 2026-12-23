import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:geolocator/geolocator.dart';

class PickedRideLocation {
  const PickedRideLocation({required this.latitude, required this.longitude});
  final double latitude;
  final double longitude;
  String get displayName => '${latitude.toStringAsFixed(5)}, ${longitude.toStringAsFixed(5)}';
}

class LocationPickerScreen extends StatefulWidget {
  const LocationPickerScreen({super.key, required this.title});
  final String title;

  @override
  State<LocationPickerScreen> createState() => _LocationPickerScreenState();
}

class _LocationPickerScreenState extends State<LocationPickerScreen> {
  // Initial view is in the Konkan region; user can pan anywhere the service supports.
  static const _konkan = LatLng(17.0005, 73.3120);
  GoogleMapController? _mapController;
  LatLng _selected = _konkan;
  bool _locating = false;
  String? _locationMessage;

  Future<void> _useCurrentLocation() async {
    setState(() { _locating = true; _locationMessage = null; });
    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) throw Exception('Please turn on your phone location service.');
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        throw Exception('Location permission is required. You can still select a point on the map.');
      }
      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 15)),
      );
      final point = LatLng(position.latitude, position.longitude);
      setState(() => _selected = point);
      await _mapController?.animateCamera(CameraUpdate.newLatLngZoom(point, 16));
    } catch (error) {
      setState(() => _locationMessage = error.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(widget.title), backgroundColor: Colors.white),
    body: Stack(children: [
      GoogleMap(
        initialCameraPosition: const CameraPosition(target: _konkan, zoom: 8),
        onMapCreated: (controller) => _mapController = controller,
        onCameraMove: (position) => _selected = position.target,
        onCameraIdle: () => setState(() {}),
        myLocationEnabled: false,
        myLocationButtonEnabled: false,
        zoomControlsEnabled: false,
        mapToolbarEnabled: false,
      ),
      const IgnorePointer(child: Center(child: Padding(
        padding: EdgeInsets.only(bottom: 38),
        child: Icon(Icons.location_pin, size: 48, color: Color(0xFFE04444)),
      ))),
      Positioned(
        right: 16, top: 16,
        child: FloatingActionButton.small(
          heroTag: 'my_location',
          backgroundColor: Colors.white,
          onPressed: _locating ? null : _useCurrentLocation,
          child: _locating ? const SizedBox(width: 18,height: 18,child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.my_location, color: Color(0xFF079957)),
        ),
      ),
      Positioned(
        left: 16, right: 16, bottom: 18,
        child: Card(
          elevation: 5,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Move the map to place the pin', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
              const SizedBox(height: 5),
              Text(_selected == _konkan ? 'Konkan map area' : 'Selected: ${_selected.latitude.toStringAsFixed(5)}, ${_selected.longitude.toStringAsFixed(5)}',
                style: const TextStyle(color: Colors.black54, fontSize: 12)),
              if (_locationMessage != null) ...[
                const SizedBox(height: 6),
                Text(_locationMessage!, style: const TextStyle(color: Colors.red, fontSize: 12)),
              ],
              const SizedBox(height: 12),
              SizedBox(width: double.infinity, child: FilledButton(
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFF079957), padding: const EdgeInsets.symmetric(vertical: 13)),
                onPressed: () => Navigator.of(context).pop(PickedRideLocation(latitude: _selected.latitude, longitude: _selected.longitude)),
                child: const Text('Confirm this location'),
              )),
            ]),
          ),
        ),
      ),
    ]),
  );
}
