import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';

const _green = Color(0xFF079957);

/// Driver application form. Requires Firebase initialization and private
/// Storage rules before real document uploads are enabled in production.
class DriverRegistrationScreen extends StatefulWidget {
  const DriverRegistrationScreen({super.key, this.onSubmitted});
  final VoidCallback? onSubmitted;
  @override
  State<DriverRegistrationScreen> createState() => _DriverRegistrationScreenState();
}

class _DriverRegistrationScreenState extends State<DriverRegistrationScreen> {
  final _name = TextEditingController();
  final _vehicleNumber = TextEditingController();
  final _vehicleModel = TextEditingController();
  final _storage = FirebaseStorage.instance;
  final _functions = FirebaseFunctions.instance;
  String _category = 'bike';
  String _ecoSubtype = 'electric_rickshaw';
  static const _ecoSubtypes = <String, String>{
    'electric_rickshaw': 'Electric Rickshaw',
    'electric_auto': 'Electric Auto',
    'electric_car': 'Electric Passenger Car',
    'other_electric_passenger_vehicle': 'Other Electric Passenger Vehicle',
  };
  final Map<String, PlatformFile> _files = {};
  bool _busy = false;
  static const _required = <String, String>{
    'aadhaar': 'Aadhaar',
    'drivingLicense': 'Driving Licence',
    'vehicleRc': 'Vehicle RC',
    'vehiclePhoto': 'Vehicle Photo',
    'profilePhoto': 'Driver Profile Photo',
  };

  @override
  void dispose() {
    _name.dispose();
    _vehicleNumber.dispose();
    _vehicleModel.dispose();
    super.dispose();
  }

  Future<void> _pick(String key) async {
    final result = await FilePicker.platform.pickFiles(
      type: (key == 'vehiclePhoto' || key == 'profilePhoto') ? FileType.image : FileType.custom,
      allowedExtensions: (key == 'vehiclePhoto' || key == 'profilePhoto') ? null : ['pdf', 'jpg', 'jpeg', 'png'],
      withData: true,
      allowMultiple: false,
    );
    if (result == null || result.files.isEmpty) return;
    final file = result.files.single;
    if (file.bytes == null || file.bytes!.isEmpty) {
      _message('Could not read this file. Please select it again.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      _message('Each document must be 8 MB or smaller.');
      return;
    }
    setState(() => _files[key] = file);
  }

  Future<void> _submit() async {
    if (_name.text.trim().isEmpty || _vehicleNumber.text.trim().isEmpty || _vehicleModel.text.trim().isEmpty) {
      _message('Please complete your name and vehicle details.');
      return;
    }
    if (_files.length != _required.length) {
      _message('Please attach all five required items, including your profile photo.');
      return;
    }
    setState(() => _busy = true);
    try {
      final uid = await _currentUid();
      final paths = <String, String>{};
      for (final entry in _files.entries) {
        final file = entry.value;
        final bytes = file.bytes;
        if (bytes == null) throw StateError('Missing file data.');
        final safeName = file.name.replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
        final path = 'driverDocuments/$uid/${entry.key}_${DateTime.now().millisecondsSinceEpoch}_$safeName';
        final contentType = _contentType(file.name);
        await _storage.ref(path).putData(bytes, SettableMetadata(contentType: contentType));
        paths[entry.key] = path;
      }
      final result = await _functions.httpsCallable('submitDriverApplication').call({
        'driverName': _name.text.trim(),
        'vehicleNumber': _vehicleNumber.text.trim(),
        'vehicleModel': _vehicleModel.text.trim(),
        'category': _category,
        if (_category == 'eco') 'vehicleSubtype': _ecoSubtype,
        'documents': paths,
      });
      if (!mounted) return;
      _message('Application submitted. Status: ${result.data['reviewStatus'] ?? 'pending'}.');
      widget.onSubmitted?.call();
    } on FirebaseException catch (error) {
      _message('Submission failed: ${error.message ?? error.code}');
    } catch (error) {
      _message('Could not submit application: $error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<String> _currentUid() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) throw StateError('Please sign in before submitting your application.');
    return user.uid;
  }

  String _contentType(String name) {
    final ext = name.split('.').last.toLowerCase();
    if (ext == 'pdf') return 'application/pdf';
    if (ext == 'png') return 'image/png';
    if (ext == 'jpg' || ext == 'jpeg') return 'image/jpeg';
    return 'application/octet-stream';
  }

  void _message(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Driver Registration')),
    body: SafeArea(child: ListView(padding: const EdgeInsets.all(18), children: [
      const Text('Become a Kokan Rides partner', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
      const SizedBox(height: 6),
      const Text('Enter your details and attach the documents needed for admin verification.', style: TextStyle(color: Colors.black54, fontSize: 12)),
      const SizedBox(height: 20),
      TextField(controller: _name, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Full name', border: OutlineInputBorder())),
      const SizedBox(height: 12),
      DropdownButtonFormField<String>(
        value: _category,
        decoration: const InputDecoration(labelText: 'Vehicle category', border: OutlineInputBorder()),
        items: const [
          DropdownMenuItem(value: 'bike', child: Text('Bike')),
          DropdownMenuItem(value: 'auto', child: Text('Auto')),
          DropdownMenuItem(value: 'eco', child: Text('Eco – Electric Vehicle')),
        ],
        onChanged: _busy ? null : (value) {
          if (value != null) setState(() => _category = value);
        },
      ),
      if (_category == 'eco') ...[
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          value: _ecoSubtype,
          decoration: const InputDecoration(labelText: 'Electric vehicle type', border: OutlineInputBorder()),
          items: _ecoSubtypes.entries.map((entry) => DropdownMenuItem(
            value: entry.key,
            child: Text(entry.value),
          )).toList(),
          onChanged: _busy ? null : (value) {
            if (value != null) setState(() => _ecoSubtype = value);
          },
        ),
      ],
      const SizedBox(height: 12),
      TextField(controller: _vehicleNumber, textCapitalization: TextCapitalization.characters, decoration: const InputDecoration(labelText: 'Vehicle registration number', hintText: 'MH-XX-XX-0000', border: OutlineInputBorder())),
      const SizedBox(height: 12),
      TextField(controller: _vehicleModel, decoration: const InputDecoration(labelText: 'Vehicle make and model', border: OutlineInputBorder())),
      const SizedBox(height: 20),
      const Text('Driver profile and required documents', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
      const SizedBox(height: 5),
      const Text('Profile photo and vehicle photo: JPG/PNG · Other documents: PDF/JPG/PNG · Maximum 8 MB each', style: TextStyle(fontSize: 11, color: Colors.black54)),
      const SizedBox(height: 10),
      ..._required.entries.map((entry) => Card(child: ListTile(
        leading: Icon(_files.containsKey(entry.key) ? Icons.check_circle : Icons.upload_file, color: _files.containsKey(entry.key) ? _green : Colors.blueGrey),
        title: Text(entry.value, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
        subtitle: Text(_files[entry.key]?.name ?? 'Not selected', maxLines: 1, overflow: TextOverflow.ellipsis),
        trailing: TextButton(onPressed: _busy ? null : () => _pick(entry.key), child: Text(_files.containsKey(entry.key) ? 'Change' : 'Upload')),
      ))),
      const SizedBox(height: 12),
      Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFFFF5E5), borderRadius: BorderRadius.circular(10)), child: const Text('Identity documents contain sensitive information. Upload only after Kokan Rides has enabled and tested private Storage access, admin-only viewing and a document deletion policy.', style: TextStyle(fontSize: 11, height: 1.4, color: Color(0xFF805A1B)))),
      const SizedBox(height: 16),
      FilledButton(onPressed: _busy ? null : _submit, style: FilledButton.styleFrom(backgroundColor: _green, padding: const EdgeInsets.symmetric(vertical: 15)), child: _busy ? const CircularProgressIndicator(color: Colors.white) : const Text('Submit for Verification')),
    ])),
  );
}
