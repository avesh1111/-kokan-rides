import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

class DriverPayoutProfilePanel extends StatefulWidget {
  const DriverPayoutProfilePanel({super.key});
  @override
  State<DriverPayoutProfilePanel> createState()=>_DriverPayoutProfilePanelState();
}
class _DriverPayoutProfilePanelState extends State<DriverPayoutProfilePanel>{
  final _name=TextEditingController(),_bank=TextEditingController(),_account=TextEditingController(),_ifsc=TextEditingController(),_upi=TextEditingController();
  String _method='bank',_verification='not_added';
  bool _loading=true,_saving=false;
  @override void initState(){super.initState();_load();}
  @override void dispose(){_name.dispose();_bank.dispose();_account.dispose();_ifsc.dispose();_upi.dispose();super.dispose();}
  Future<void> _load() async{
    try{
      final r=await FirebaseFunctions.instance.httpsCallable('getMyPayoutProfile').call<Map<String,dynamic>>();
      final d=r.data;
      if(d['exists']==true){_name.text=d['accountHolderName']?.toString()??'';_bank.text=d['bankName']?.toString()??'';_account.text=d['accountNumber']?.toString()??'';_ifsc.text=d['ifsc']?.toString()??'';_upi.text=d['upiId']?.toString()??'';_method=d['preferredMethod']?.toString()??'bank';_verification=d['verificationStatus']?.toString()??'pending';}
    }catch(e){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text('Could not load payout profile: $e')));}
    finally{if(mounted)setState(()=>_loading=false);}
  }
  Future<void> _save() async{
    if(_name.text.trim().isEmpty){ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('Enter account holder name.')));return;}
    setState(()=>_saving=true);
    try{
      final r=await FirebaseFunctions.instance.httpsCallable('saveMyPayoutProfile').call<Map<String,dynamic>>({
        'accountHolderName':_name.text.trim(),'bankName':_bank.text.trim(),'accountNumber':_account.text.trim(),'ifsc':_ifsc.text.trim(),'upiId':_upi.text.trim(),'preferredMethod':_method,
      });
      if(!mounted)return;
      setState(()=>_verification=r.data['verificationStatus']?.toString()??'pending');
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('Payout details saved. Admin verification is pending.')));
    }catch(e){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text('Could not save payout details: $e')));}
    finally{if(mounted)setState(()=>_saving=false);}
  }
  @override Widget build(BuildContext context)=>Container(
    margin:const EdgeInsets.only(top:14),padding:const EdgeInsets.all(14),
    decoration:BoxDecoration(color:Colors.white,borderRadius:BorderRadius.circular(14),border:Border.all(color:const Color(0xFFE2EAE4))),
    child:_loading?const Center(child:CircularProgressIndicator()):Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      const Text('Payout profile',style:TextStyle(fontWeight:FontWeight.w800,fontSize:16)),
      const SizedBox(height:5),
      Text('Verification: $_verification',style:const TextStyle(fontSize:11,color:Colors.black54)),
      const SizedBox(height:10),
      TextField(controller:_name,decoration:const InputDecoration(labelText:'Account holder name',border:OutlineInputBorder())),
      const SizedBox(height:9),
      DropdownButtonFormField<String>(value:_method,decoration:const InputDecoration(labelText:'Preferred payout method',border:OutlineInputBorder()),items:const[DropdownMenuItem(value:'bank',child:Text('Bank transfer')),DropdownMenuItem(value:'upi',child:Text('UPI'))],onChanged:_saving?(v)=>null:(v)=>setState(()=>_method=v??'bank')),
      if(_method=='bank')...[
        const SizedBox(height:9),TextField(controller:_bank,decoration:const InputDecoration(labelText:'Bank name',border:OutlineInputBorder())),
        const SizedBox(height:9),TextField(controller:_account,keyboardType:TextInputType.number,obscureText:true,decoration:const InputDecoration(labelText:'Bank account number',helperText:'Hidden while typing',border:OutlineInputBorder())),
        const SizedBox(height:9),TextField(controller:_ifsc,textCapitalization:TextCapitalization.characters,decoration:const InputDecoration(labelText:'IFSC code',border:OutlineInputBorder())),
      ],
      if(_method=='upi')...[
        const SizedBox(height:9),TextField(controller:_upi,keyboardType:TextInputType.emailAddress,decoration:const InputDecoration(labelText:'UPI ID',hintText:'name@bank',border:OutlineInputBorder())),
      ],
      const SizedBox(height:10),
      const Text('Bank/UPI details are stored in the private Firebase database. Do not share OTP, UPI PIN or passwords. Payout is not automatic.',style:TextStyle(fontSize:10,color:Colors.black54)),
      const SizedBox(height:8),
      SizedBox(width:double.infinity,child:FilledButton(onPressed:_saving?null:_save,child:Text(_saving?'Saving…':'Save payout details'))),
    ]),
  );
}
