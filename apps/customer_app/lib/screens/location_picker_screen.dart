import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:geolocator/geolocator.dart';
import '../services/ride_place_search_service.dart';

class PickedRideLocation {
  const PickedRideLocation({required this.latitude, required this.longitude, this.placeName});
  final double latitude;
  final double longitude;
  final String? placeName;
  String get displayName => placeName ?? '${latitude.toStringAsFixed(5)}, ${longitude.toStringAsFixed(5)}';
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
  final _searchController = TextEditingController();
  List<RidePlaceSuggestion> _suggestions = [];
  bool _searching = false;
  String? _searchMessage;
  String? _selectedPlaceName;

  Future<void> _searchPlaces() async {
    final query = _searchController.text.trim();
    if (query.length < 2) { setState(() => _searchMessage = 'Type at least 2 characters.'); return; }
    setState(() { _searching = true; _searchMessage = null; });
    try {
      final results = await RidePlaceSearchService().search(query);
      if (!mounted) return;
      setState(() { _suggestions = results; if (results.isEmpty) _searchMessage = 'No matching places found.'; });
    } catch (error) {
      if (mounted) setState(() => _searchMessage = 'Search unavailable. Please try again.');
    } finally { if (mounted) setState(() => _searching = false); }
  }

  Future<void> _selectSuggestion(RidePlaceSuggestion place) async {
    final point = LatLng(place.latitude, place.longitude);
    setState(() { _selected = point; _suggestions = []; _selectedPlaceName = place.name; _searchController.text = place.name; });
    await _mapController?.animateCamera(CameraUpdate.newLatLngZoom(point, 16));
  }

  @override
  void dispose() { _searchController.dispose(); super.dispose(); }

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
        onCameraMove: (position) { _selected = position.target; _selectedPlaceName = null; },
        onCameraIdle: () => setState(() {}),
        myLocationEnabled: false,
        myLocationButtonEnabled: false,
        zoomControlsEnabled: false,
        mapToolbarEnabled: false,
      ),
      Positioned(left: 16, right: 16, top: 14, child: Material(
        elevation: 4, borderRadius: BorderRadius.circular(14), color: Colors.white,
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: Row(children: [
            const Icon(Icons.search, color: Color(0xFF079957)),
            const SizedBox(width: 8),
            Expanded(child: TextField(
              controller: _searchController,
              textInputAction: TextInputAction.search,
              onSubmitted: (_) => _searchPlaces(),
              decoration: const InputDecoration(
                hintText: 'Search address, landmark or railway station',
                border: InputBorder.none,
                isDense: true,
              ),
            )),
            IconButton(onPressed: _searching ? null : _searchPlaces,
              icon: _searching ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.arrow_forward, color: Color(0xFF079957))),
          ])),
          if (_searchMessage != null) Padding(padding: const EdgeInsets.all(10), child: Text(_searchMessage!, style: const TextStyle(fontSize: 12, color: Colors.black54))),
          if (_suggestions.isNotEmpty) ConstrainedBox(
            constraints: const BoxConstraints(maxHeight: 230),
            child: ListView.separated(
              shrinkWrap: true, itemCount: _suggestions.length,
              separatorBuilder: (_, __) => const Divider(height: 1),
              itemBuilder: (context, index) {
                final place = _suggestions[index];
                return ListTile(
                  dense: true,
                  leading: Icon(place.isRailwayStation ? Icons.train : Icons.place_outlined, color: const Color(0xFF079957)),
                  title: Text(place.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text(place.address, maxLines: 2, overflow: TextOverflow.ellipsis),
                  onTap: () => _selectSuggestion(place),
                );
              },
            ),
          ),
        ]),
      )),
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
                onPressed: () => Navigator.of(context).pop(PickedRideLocation(latitude: _selected.latitude, longitude: _selected.longitude, placeName: _selectedPlaceName)),
                child: const Text('Confirm this location'),
              )),
            ]),
          ),
        ),
      ),
    ]),
  );
}
