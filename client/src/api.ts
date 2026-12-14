const API=import.meta.env.VITE_API_URL||'http://localhost:4000';
export async function request(path:string,opts:RequestInit={},admin=false){
 const token=localStorage.getItem('adminToken'),player=localStorage.getItem('playerToken');
 const headers:any={'Content-Type':'application/json',...(opts.headers||{})};
 if(admin&&token)headers.Authorization=`Bearer ${token}`;
 if(!admin&&player)headers['x-player-token']=player;
 const res=await fetch(API+path,{...opts,headers});
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw new Error(data.error||'Request failed');
 return data;
}
export const socketUrl=import.meta.env.VITE_SOCKET_URL||'http://localhost:4000';
export {API};
