import 'dart:io';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

class DriverPushService {
  DriverPushService({FirebaseMessaging? messaging, FirebaseFunctions? functions})
      : _messaging = messaging ?? FirebaseMessaging.instance,
        _functions = functions ?? FirebaseFunctions.instance;
  final FirebaseMessaging _messaging;
  final FirebaseFunctions _functions;

  Future<void> register() async {
    await _messaging.requestPermission(alert: true, badge: true, sound: true);
    final token = await _messaging.getToken();
    if (token == null || token.isEmpty) return;
    await _functions.httpsCallable('registerMyDeviceToken').call({
      'token': token,
      'platform': Platform.isIOS ? 'ios' : 'android',
    });
    _messaging.onTokenRefresh.listen((freshToken) {
      _functions.httpsCallable('registerMyDeviceToken').call({
        'token': freshToken,
        'platform': Platform.isIOS ? 'ios' : 'android',
      });
    });
  }

  Stream<RemoteMessage> get foregroundMessages => FirebaseMessaging.onMessage;
}
