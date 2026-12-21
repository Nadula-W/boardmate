"""Integration checks against an empty, local BoardMate instance."""
from urllib.request import build_opener,HTTPCookieProcessor,Request
from urllib.error import HTTPError
from uuid import uuid4
from datetime import date
import json
url='http://127.0.0.1:8095/api?op='
def user(n):
 client=build_opener(HTTPCookieProcessor())
 def call(op,fail=False,**kw):
  try:
   response=json.load(client.open(Request(url+op,json.dumps(kw).encode(),{'Content-Type':'application/json'})))
  except HTTPError as e:
   if fail and e.code==400:return
   raise
  assert not fail,op
  return response
 call('register',name=n,email=str(uuid4())+'@example.com',password='testing-only')
 call('profile',name=n,account='000',bank='Fixture',holder=n,branch='Test',qr='data:image/jpeg;base64,/9j/2Q==')
 return call
a,b,c,z=map(user,'ABCZ')
g=a('create',name='Test',fee=100000,day=10)['id']
def state():return a('state',id=g)
for client in (b,c):client('join',code=state()['group']['invite'])
A,B,C=[client('state')['me']['id'] for client in [a,b,c]]
def post(client,op='add',**kw):
 return client(op,id=g,version=state()['group']['version'],**kw)
def last():return state()['group']['items'][-1]['id']
def ledger():return state()['ledger']
today=state()['today']
args=dict(kind='contribution',amount=100000,title='Monthly',month=today[:7])
post(b,**args);post(b,**args,fail=True);post(b,'review',item=last(),decision='confirmed',fail=True)
post(a,'review',item=last(),decision='confirmed')
assert ledger()['fund']==100000
purchase=dict(kind='expense',payer=A,category='Food',title='Bread',date=today)
post(a,**purchase,source='fund',amount=20000)
post(b,**purchase,source='claim',amount=30000)
assert ledger()['reserved']==30000
post(b,**purchase,source='fund',amount=50001,fail=True)
post(a,'review',item=last(),decision='confirmed')
assert ledger()['fund']==50000 and not ledger()['original']
for x,y in [(A,B),(B,C)]:post(a,kind='debt',title='test',amount=50000,payer=x,to=y,date=today)
assert len(ledger()['original'])==2 and ledger()['simplified']==[{'from':A,'to':C,'amount':50000}]
pay=dict(kind='payment',title='Cash',mode='simplified',amount=30000,to=C)
post(z,**pay,fail=True);post(a,**pay);post(a,**pay,fail=True)
post(b,'review',item=last(),decision='confirmed',fail=True)
assert ledger()['net'][A]==-50000
post(c,'review',item=last(),decision='confirmed')
assert ledger()['net'][A]==-20000
post(a,kind='payment',title='Cash',mode='original',amount=20000,to=C)
post(c,'review',item=last(),decision='confirmed')
assert not ledger()['original']
post(a,**purchase,amount=10001,source='personal',shares={A:3334,B:3333,C:3334})
assert ledger()['net'][A]==6667
post(a,**purchase,amount=10001,source='personal',shares={A:10},fail=True)
post(a,'review',item=last(),decision='void')
assert not ledger()['original']
assert z('state',id=g)['groups']==[]
print('PASS multi-user ledger, roles, contributions, reimbursement, overdraft, transfers, rounding, reversal and group isolation')
assert b('state',id=g)['group']['invite'] is None
key=state()['me']['qr']
assert b('picture',id=g,key=key)['url'].startswith('data:image/jpeg')
z('picture',id=g,key=key,fail=True)
demo=z('demo')['id']
assert len(z('state',id=demo)['members'])==9
from concurrent.futures import ThreadPoolExecutor
v=state()['group']['version']
def race(client):
 try:
  client('add',id=g,version=v,**purchase,amount=100,source='fund')
  return True
 except HTTPError as e:
  assert e.code==400
  return False
with ThreadPoolExecutor(2) as pool:
 assert sum(pool.map(race,[a,b]))==1
assert ledger()['fund']==49900
print('PASS image access, demo and concurrent edits')
