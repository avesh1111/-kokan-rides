import 'package:firebase_auth/firebase_auth.dart';

/// Phone OTP authentication only. Profile/role creation must be performed by
/// trusted backend code; never let a client assign itself an admin/driver role.
class CustomerAuthService {
  CustomerAuthService({FirebaseAuth? auth}) : _auth = auth ?? FirebaseAuth.instance;

  final FirebaseAuth _auth;

  Future<void> sendOtp({
    required String phoneNumber,
    required void Function(String verificationId) onCodeSent,
    required void Function(String message) onError,
  }) async {
    if (!RegExp(r'^\+[1-9]\d{7,14}$').hasMatch(phoneNumber)) {
      onError('Enter a valid phone number in international format, e.g. +919876543210.');
      return;
    }

    try {
      await _auth.verifyPhoneNumber(
        phoneNumber: phoneNumber,
        timeout: const Duration(seconds: 60),
        verificationCompleted: (credential) async {
          try {
            await _auth.signInWithCredential(credential);
          } on FirebaseAuthException catch (error) {
            onError(error.message ?? 'Automatic phone verification failed. Please enter the SMS code.');
          } catch (_) {
            onError('Automatic phone verification failed. Please enter the SMS code.');
          }
        },
        verificationFailed: (error) => onError(error.message ?? 'Phone verification failed.'),
        codeSent: (verificationId, _) => onCodeSent(verificationId),
        codeAutoRetrievalTimeout: (_) {},
      );
    } on FirebaseAuthException catch (error) {
      onError(error.message ?? 'Could not send OTP.');
    } catch (_) {
      onError('Could not start phone verification. Please try again.');
    }
  }

  Future<UserCredential> verifyOtp({
    required String verificationId,
    required String smsCode,
  }) async {
    if (smsCode.length != 6 || !RegExp(r'^\d{6}$').hasMatch(smsCode)) {
      throw const FormatException('OTP must contain exactly 6 digits.');
    }
    final credential = PhoneAuthProvider.credential(
      verificationId: verificationId,
      smsCode: smsCode,
    );
    return _auth.signInWithCredential(credential);
  }

  Future<void> signOut() => _auth.signOut();

  User? get currentUser => _auth.currentUser;
}
