import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';

/// Server-authoritative online/offline switch.
///
/// The callable checks the authenticated UID against the driver's verified
/// application and account status. Do not replace this with a direct
/// Firestore write from the client.
class DriverAvailabilityService {
  DriverAvailabilityService({
    FirebaseFunctions? functions,
    FirebaseAuth? auth,
  })  : _functions = functions ?? FirebaseFunctions.instance,
        _auth = auth ?? FirebaseAuth.instance;

  final FirebaseFunctions _functions;
  final FirebaseAuth _auth;

  Future<bool> getOnline() async {
    final user = _auth.currentUser;
    if (user == null) {
      throw StateError('Please sign in before checking availability.');
    }
    final result = await _functions.httpsCallable('getMyDriverAvailability')
        .call<Map<String, dynamic>>();
    final data = result.data;
    if (data['ok'] != true || data['online'] is! bool) {
      throw StateError('The server did not return a valid availability state.');
    }
    return data['online'] as bool;
  }

  Future<bool> setOnline(bool online) async {
    final user = _auth.currentUser;
    if (user == null) {
      throw StateError('Please sign in before changing availability.');
    }
    final callable = _functions.httpsCallable('setDriverAvailability');
    final result = await callable.call<Map<String, dynamic>>({
      'online': online,
    });
    final data = result.data;
    if (data['ok'] != true || data['online'] != online) {
      throw StateError('The server did not confirm the availability change.');
    }
    return data['online'] as bool;
  }
}
