import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';

class CustomerProfileService {
  CustomerProfileService({
    FirebaseFunctions? functions,
    FirebaseAuth? auth,
  })  : _functions = functions ?? FirebaseFunctions.instance,
        _auth = auth ?? FirebaseAuth.instance;

  final FirebaseFunctions _functions;
  final FirebaseAuth _auth;

  Future<void> ensureProfile() async {
    if (_auth.currentUser == null) {
      throw StateError('Sign in is required.');
    }
    final callable = _functions.httpsCallable('ensureCustomerProfile');
    final result = await callable.call<Map<String, dynamic>>();
    if (result.data['role'] != 'customer' ||
        result.data['accountStatus'] != 'active') {
      throw StateError('This account is not active for customer bookings.');
    }
  }
}
