import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

const green = Color(0xFF079957);

class DriverEarningsPanel extends StatefulWidget {
  const DriverEarningsPanel({super.key});
  @override
  State<DriverEarningsPanel> createState() => _DriverEarningsPanelState();
}
class _DriverEarningsPanelState extends State<DriverEarningsPanel> {
  late Future<Map<String,dynamic>> _future;
  @override
  void initState(){super.initState();_future=_load();}
  Future<Map<String,dynamic>> _load() async {
    final result=await FirebaseFunctions.instance.httpsCallable('listMyDriverEarnings').call<Map<String,dynamic>>();
    return result.data;
  }
  void _refresh()=>setState(()=>_future=_load());
  @override
  Widget build(BuildContext context)=>Container(
    margin: const EdgeInsets.only(top:16),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(color:Colors.white,borderRadius:BorderRadius.circular(14),border:Border.all(color:const Color(0xFFE2EAE4))),
    child: Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      Row(children:[const Expanded(child:Text('My earnings',style:TextStyle(fontWeight:FontWeight.w800,fontSize:16))),IconButton(onPressed:_refresh,icon:const Icon(Icons.refresh),tooltip:'Refresh earnings')]),
      FutureBuilder<Map<String,dynamic>>(future:_future,builder:(context,snapshot){
        if(snapshot.connectionState!=ConnectionState.done)return const Padding(padding:EdgeInsets.all(12),child:Center(child:CircularProgressIndicator()));
        if(snapshot.hasError)return Text('Earnings unavailable: ${snapshot.error}',style:const TextStyle(fontSize:11,color:Colors.red));
        final data=snapshot.data??const <String,dynamic>{};
        final totals=data['totals'] as Map? ?? const {};
        final rows=data['earnings'] as List? ?? const [];
        return Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
          Row(children:[
            Expanded(child:_earningMetric('Recorded',totals['recorded'])),
            Expanded(child:_earningMetric('Paid',totals['paid'])),
            Expanded(child:_earningMetric('Pending',totals['pending'])),
          ]),
          const SizedBox(height:12),
          const Text('Recent completed rides',style:TextStyle(fontSize:12,fontWeight:FontWeight.w700)),
          if(rows.isEmpty) const Padding(padding:EdgeInsets.only(top:8),child:Text('Completed ride earnings will appear here.',style:TextStyle(fontSize:11,color:Colors.black54))),
          ...rows.take(8).map((raw){
            final row=raw as Map;
            final amount=(row['driverGrossEarning'] as num?)?.toDouble()??0;
            return ListTile(dense:true,contentPadding:EdgeInsets.zero,title:Text('Ride ${row['rideId']}',style:const TextStyle(fontSize:11,fontWeight:FontWeight.w700)),subtitle:Text('${row['paymentStatus']} · ${row['payoutStatus']}',style:const TextStyle(fontSize:10)),trailing:Text('₹${amount.toStringAsFixed(2)}',style:const TextStyle(fontWeight:FontWeight.w800,color:green)));
          }),
          const Text('Earnings are recorded estimates until customer payment is verified and payout is marked paid by Admin.',style:TextStyle(fontSize:10,color:Colors.black54)),
        ]);
      }),
    ]),
  );
}
Widget _earningMetric(String label,dynamic value)=>Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text(label,style:const TextStyle(fontSize:10,color:Colors.black54)),const SizedBox(height:3),Text('₹${((value as num?)?.toDouble()??0).toStringAsFixed(0)}',style:const TextStyle(fontWeight:FontWeight.w900,fontSize:15))]);
