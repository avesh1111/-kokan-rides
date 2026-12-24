import 'dart:async';
import 'dart:io';

import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

class DriverPushService {
  DriverPushService({FirebaseMessaging? messaging, FirebaseFunctions? functions})
      : _messaging = messaging ?? FirebaseMessaging.instance,
        _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseMessaging _messaging;
  final FirebaseFunctions _functions;
  StreamSubscription<String>? _tokenRefreshSubscription;

  Future<void> register() async {
    await _messaging.requestPermission(alert: true, badge: true, sound: true);
    final token = await _messaging.getToken();
    if (token != null && token.isNotEmpty) {
      await _saveToken(token);
    }

    // Keep the listener alive for the lifetime of this service and replace it
    // safely if register() is called again.
    await _tokenRefreshSubscription?.cancel();
    _tokenRefreshSubscription = _messaging.onTokenRefresh.listen((freshToken) {
      if (freshToken.isNotEmpty) {
        _saveToken(freshToken).catchError((Object _) {
          // The next token refresh or app launch will retry registration.
        });
      }
    });
  }

  Future<void> _saveToken(String token) async {
    await _functions.httpsCallable('registerMyDeviceToken').call({
      'token': token,
      'platform': Platform.isIOS ? 'ios' : 'android',
    });
  }

  Future<void> unregister() async {
    await _tokenRefreshSubscription?.cancel();
    _tokenRefreshSubscription = null;
    final token = await _messaging.getToken();
    if (token == null || token.isEmpty) return;
    await _functions.httpsCallable('unregisterMyDeviceToken').call({
      'token': token,
    });
  }

  Future<void> dispose() async {
    await _tokenRefreshSubscription?.cancel();
    _tokenRefreshSubscription = null;
  }

  Stream<RemoteMessage> get foregroundMessages => FirebaseMessaging.onMessage;

  /// Emitted when the user taps a notification while the app is in background.
  Stream<RemoteMessage> get openedFromBackground =>
      FirebaseMessaging.onMessageOpenedApp;

  /// Returns the notification that launched a terminated app, if any.
  Future<RemoteMessage?> getInitialMessage() => _messaging.getInitialMessage();
}
