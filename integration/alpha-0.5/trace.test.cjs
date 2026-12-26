const test=require('node:test'),assert=require('node:assert/strict');
const trace=require('./ui/trace.js');
const output=(code,expected)=>{
  const f=trace(code).at(-1);assert(!f.error,f.msg);assert.equal(f.output.trim(),expected)
};
test('HS Java subset',()=>{
 output('int[] a={3,1,4,2}; int sum=0;for(int i=0;i<a.length;i++){sum+=a[i];}System.out.println(sum);','10');
 output('int x=5; while(x>0){ if(x%2==0){System.out.print(x);} else System.out.print("!"); x--; }','!4!2!');
 output('int[] a=new int[3];for(int i=0;i<3;i++)a[i]=i*2; System.out.println(a[2]);','4');
 output('String s="a:b"; if(s.length()==3&&s.substring(0,1).equals("a"))System.out.println(s.substring(s.indexOf(":")+1));','b');
 output('public class Main { static int f(int n){if(n<2)return 1;return n*f(n-1);} public static void main(String[] args){System.out.println(f(5));}}','120');
 output('int a=2147483647; a++;System.out.println(a);','-2147483648');
 output('boolean yes=true; if(yes || (1/0>0)) System.out.println(-5 / 2);','-2');
});
test('unsupported and invalid code must stop explicitly',()=>{
 for(const text of ['double x=1.0;','import java.io.File;','System.exit(0);','int x=0;while(true) x++;','String s="X";System.out.println(s.substring(-1));','int x=1/0;','int[] a=new int[301];','int f(){return f();}f();','String v="x";v.unknown();']){
   assert.equal(trace(text).at(-1).error,true,text)
 }
 const last=trace('int[] a={1};\nSystem.out.println(a[1]);').at(-1);
 assert.equal(last.line,2);assert.match(last.msg,/越界/);
});
