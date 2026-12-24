import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/customer_auth_service.dart';

const _green = Color(0xFF079957);
const _ink = Color(0xFF111D19);

/// OTP form UI. The host app must initialize Firebase before opening this page.
class CustomerLoginScreen extends StatefulWidget {
  const CustomerLoginScreen({super.key});
  @override
  State<CustomerLoginScreen> createState() => _CustomerLoginScreenState();
}

class _CustomerLoginScreenState extends State<CustomerLoginScreen> {
  final _phone = TextEditingController();
  final _otp = TextEditingController();
  final _auth = CustomerAuthService();
  String? _verificationId;
  bool _busy = false;

  @override
  void dispose() {
    _phone.dispose();
    _otp.dispose();
    super.dispose();
  }

  Future<void> _sendCode() async {
    setState(() => _busy = true);
    await _auth.sendOtp(
      phoneNumber: _phone.text.trim(),
      onCodeSent: (id) {
        if (!mounted) return;
        setState(() { _verificationId = id; _busy = false; });
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('OTP sent. Please check your SMS.')));
      },
      onError: (message) {
        if (!mounted) return;
        setState(() => _busy = false);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
      },
    );
    if (mounted && _busy) setState(() => _busy = false);
  }

  Future<void> _verify() async {
    final id = _verificationId;
    if (id == null) return;
    if (!RegExp(r'^\d{6}$').hasMatch(_otp.text.trim())) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter the six-digit OTP.')),
      );
      return;
    }
    setState(() => _busy = true);
    try {
      await _auth.verifyOtp(verificationId: id, smsCode: _otp.text.trim());
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Phone verified. Loading your account…')),
      );
      // The parent app must observe FirebaseAuth.authStateChanges and load
      // the trusted customer profile before navigating to authenticated pages.
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Verification failed: $error')),
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xFFF5F8F6),
    body: SafeArea(child: Center(child: SingleChildScrollView(padding: const EdgeInsets.all(22), child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 430),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Container(width: 58,height: 58,alignment: Alignment.center,decoration: BoxDecoration(color: _ink,borderRadius: BorderRadius.circular(16)),child: const Text('KR',style: TextStyle(color: Colors.white,fontWeight: FontWeight.w900,fontSize: 20))),
        const SizedBox(height: 25),
        const Text('Welcome to Kokan Rides',style: TextStyle(fontSize: 25,fontWeight: FontWeight.w900,color: _ink)),
        const SizedBox(height: 7),
        const Text('Sign in with your mobile number to book a ride across Konkan.',style: TextStyle(fontSize: 13,color: Colors.black54,height: 1.5)),
        const SizedBox(height: 28),
        TextField(controller: _phone,keyboardType: TextInputType.phone,enabled: _verificationId == null,decoration: const InputDecoration(prefixIcon: Icon(Icons.phone_android),labelText: 'Mobile number',hintText: '+919876543210',helperText: 'Include country code, e.g. +91',border: OutlineInputBorder())),
        if (_verificationId != null) ...[
          const SizedBox(height: 14),
          TextField(controller: _otp,keyboardType: TextInputType.number,textInputAction: TextInputAction.done,maxLength: 6,inputFormatters: [FilteringTextInputFormatter.digitsOnly,LengthLimitingTextInputFormatter(6)],decoration: const InputDecoration(prefixIcon: Icon(Icons.lock_outline),labelText: '6-digit OTP',border: OutlineInputBorder())),
        ],
        const SizedBox(height: 16),
        FilledButton(onPressed: _busy ? null : (_verificationId == null ? _sendCode : _verify),style: FilledButton.styleFrom(backgroundColor: _green,padding: const EdgeInsets.symmetric(vertical: 15)),child: _busy ? const SizedBox(width:19,height:19,child:CircularProgressIndicator(strokeWidth:2,color:Colors.white)) : Text(_verificationId == null ? 'Send OTP' : 'Verify & Continue')),
        if (_verificationId != null) TextButton(onPressed: _busy ? null : () => setState(() { _verificationId = null; _otp.clear(); }),child: const Text('Change mobile number')),
        const SizedBox(height: 20),
        const Text('By continuing, you agree to the Kokan Rides Terms of Service and Privacy Policy.',textAlign: TextAlign.center,style: TextStyle(fontSize: 10,color: Colors.black45,height: 1.5)),
      ]),
    )))),
  );
}
).hasMatch(_otp.text.trim())) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Enter the six-digit OTP.')));
      return;
    }
    setState(() => _busy = true);
    try {
      await _auth.verifyOtp(verificationId: id, smsCode: _otp.text.trim());
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Phone verified. Loading your account…')));
      // The parent app must observe FirebaseAuth.authStateChanges and load
      // the trusted customer profile before navigating to authenticated pages.
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Verification failed: $error')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xFFF5F8F6),
    body: SafeArea(child: Center(child: SingleChildScrollView(padding: const EdgeInsets.all(22), child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 430),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Container(width: 58,height: 58,alignment: Alignment.center,decoration: BoxDecoration(color: _ink,borderRadius: BorderRadius.circular(16)),child: const Text('KR',style: TextStyle(color: Colors.white,fontWeight: FontWeight.w900,fontSize: 20))),
        const SizedBox(height: 25),
        const Text('Welcome to Kokan Rides',style: TextStyle(fontSize: 25,fontWeight: FontWeight.w900,color: _ink)),
        const SizedBox(height: 7),
        const Text('Sign in with your mobile number to book a ride across Konkan.',style: TextStyle(fontSize: 13,color: Colors.black54,height: 1.5)),
        const SizedBox(height: 28),
        TextField(controller: _phone,keyboardType: TextInputType.phone,enabled: _verificationId == null,decoration: const InputDecoration(prefixIcon: Icon(Icons.phone_android),labelText: 'Mobile number',hintText: '+919876543210',helperText: 'Include country code, e.g. +91',border: OutlineInputBorder())),
        if (_verificationId != null) ...[
          const SizedBox(height: 14),
          TextField(controller: _otp,keyboardType: TextInputType.number,maxLength: 6,decoration: const InputDecoration(prefixIcon: Icon(Icons.lock_outline),labelText: '6-digit OTP',border: OutlineInputBorder())),
        ],
        const SizedBox(height: 16),
        FilledButton(onPressed: _busy ? null : (_verificationId == null ? _sendCode : _verify),style: FilledButton.styleFrom(backgroundColor: _green,padding: const EdgeInsets.symmetric(vertical: 15)),child: _busy ? const SizedBox(width:19,height:19,child:CircularProgressIndicator(strokeWidth:2,color:Colors.white)) : Text(_verificationId == null ? 'Send OTP' : 'Verify & Continue')),
        if (_verificationId != null) TextButton(onPressed: _busy ? null : () => setState(() { _verificationId = null; _otp.clear(); }),child: const Text('Change mobile number')),
        const SizedBox(height: 20),
        const Text('By continuing, you agree to the Kokan Rides Terms of Service and Privacy Policy.',textAlign: TextAlign.center,style: TextStyle(fontSize: 10,color: Colors.black45,height: 1.5)),
      ]),
    )))),
  );
}
