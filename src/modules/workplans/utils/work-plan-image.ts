import { DailyWorkPlanTeamEntry, Personnel, Vehicle, WorkPlanAbsence } from "@/types/domain";

type DraftEntry = Omit<DailyWorkPlanTeamEntry, "id">;
type ImageInput = { date:string; entries:DraftEntry[]; absences:WorkPlanAbsence[]; personnel:Personnel[]; vehicles:Vehicle[] };

const colors = ["#dff2ff", "#fff3c4", "#d5f8e9", "#ece9ff", "#ffe2e2", "#dff2ff", "#fff3c4"];
const width = 1400;
const padding = 22;
const columns = [500, 200, 190, 285, 181];

function roundedRect(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();ctx.stroke();}
function line(ctx:CanvasRenderingContext2D,x1:number,y1:number,x2:number,y2:number){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
function centerText(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,w:number){ctx.textAlign="center";ctx.fillText(text,x+w/2,y);ctx.textAlign="left";}

export async function createWorkPlanImage(input:ImageInput):Promise<Blob>{
  const rowHeights=input.entries.map(entry=>Math.max(165,115+Math.ceil((entry.memberSnapshots?.filter(member=>!member.isChief).length??entry.memberPersonnelIds.length)/2)*48));
  const absenceHeight=input.absences.length?90+input.absences.length*58:0;
  const height=190+58+rowHeights.reduce((sum,value)=>sum+value,0)+absenceHeight+60;
  const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Görsel oluşturulamadı.");
  ctx.fillStyle="#ffffff";ctx.fillRect(0,0,width,height);ctx.strokeStyle="#d9e0e8";ctx.lineWidth=2;
  ctx.fillStyle="#ffffff";roundedRect(ctx,2,2,width-4,height-4,28);

  ctx.fillStyle="#ffffff";ctx.strokeStyle="#d9e0e8";roundedRect(ctx,24,28,80,80,20);
  ctx.fillStyle="#b18a42";ctx.strokeStyle="#b18a42";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(64,68,30,20,0,0,Math.PI*2);ctx.stroke();
  ctx.font="700 20px Arial";ctx.fillStyle="#2f3540";centerText(ctx,"AZG",24,75,80);
  ctx.font="700 28px Arial";centerText(ctx,"AZG İLETİŞİM MERKEZ",0,50,width);
  ctx.font="700 27px Arial";centerText(ctx,"GÜNLÜK İŞ PLANI",0,91,width);
  const formatted=new Intl.DateTimeFormat("tr-TR").format(new Date(`${input.date}T12:00:00`));
  ctx.font="400 21px Arial";ctx.fillStyle="#596273";centerText(ctx,formatted,0,126,width);
  ctx.strokeStyle="#d9e0e8";line(ctx,24,160,width-24,160);

  let y=188;const tableX=padding;const tableW=columns.reduce((a,b)=>a+b,0);
  ctx.fillStyle="#f0f3f8";ctx.strokeStyle="#d9e0e8";roundedRect(ctx,tableX,y,tableW,58,16);
  const headers=["PERSONEL","ARAÇ PLAKASI","EKİP TÜRÜ","PROJE ADI","PROJE ID"];
  ctx.font="700 17px Arial";ctx.fillStyle="#596273";let x=tableX;
  headers.forEach((header,index)=>{centerText(ctx,header,x,y+36,columns[index]);if(index)line(ctx,x,y,x,y+58);x+=columns[index];});y+=58;

  input.entries.forEach((entry,index)=>{
    const h=rowHeights[index];ctx.fillStyle=colors[index%colors.length];ctx.strokeStyle="#d9e0e8";ctx.fillRect(tableX,y,tableW,h);ctx.strokeRect(tableX,y,tableW,h);
    x=tableX;for(let c=1;c<columns.length;c++){x+=columns[c-1];line(ctx,x,y,x,y+h);}
    const currentChief=input.personnel.find(person=>person.id===entry.leaderPersonnelId),snapshotChief=entry.memberSnapshots?.find(person=>person.isChief);
    const chief={name:snapshotChief?.fullName||(currentChief?`${currentChief.firstName} ${currentChief.lastName}`:"-"),position:snapshotChief?.jobTitle||currentChief?.position||"",phone:snapshotChief?.phone||currentChief?.phone||"-"};
    const members=entry.memberSnapshots?.filter(person=>!person.isChief).map(person=>({name:person.fullName,position:person.jobTitle}))??entry.memberPersonnelIds.map(id=>input.personnel.find(person=>person.id===id)).filter((person):person is Personnel=>Boolean(person)).map(person=>({name:`${person.firstName} ${person.lastName}`,position:person.position}));
    ctx.fillStyle="#18202d";ctx.font="700 20px Arial";centerText(ctx,chief.name,tableX,y+28,columns[0]);
    let chiefLine=48;if(chief.position){ctx.font="400 14px Arial";ctx.fillStyle="#536072";centerText(ctx,`(${chief.position})`,tableX,y+chiefLine,columns[0]);chiefLine+=20;}
    ctx.font="400 17px Arial";ctx.fillStyle="#536072";centerText(ctx,chief.phone,tableX,y+chiefLine,columns[0]);const separatorY=y+chiefLine+15;line(ctx,tableX+18,separatorY,tableX+columns[0]-18,separatorY);
    members.forEach((person,memberIndex)=>{const half=columns[0]/2;const memberX=tableX+(memberIndex%2)*half;const memberY=separatorY+28+Math.floor(memberIndex/2)*48;ctx.font="400 17px Arial";ctx.fillStyle="#18202d";centerText(ctx,person.name,memberX,memberY,half);if(person.position){ctx.font="400 13px Arial";ctx.fillStyle="#536072";centerText(ctx,`(${person.position})`,memberX,memberY+19,half);}});
    const vehicle=input.vehicles.find(item=>item.id===entry.vehicleId);
    const values=[entry.vehiclePlateSnapshot||vehicle?.plate||"-",entry.teamType||"-",entry.projectName||entry.projectFreeText||"-",entry.projectCode.trim()||"-"];
    x=tableX+columns[0];ctx.font="700 18px Arial";ctx.fillStyle="#18202d";
    values.forEach((value,valueIndex)=>{ctx.textAlign="left";ctx.fillText(value,x+14,y+h/2+7,columns[valueIndex+1]-28);x+=columns[valueIndex+1];});
    y+=h;
  });

  if(input.absences.length){y+=28;ctx.fillStyle="#e7edf4";ctx.strokeStyle="#d9e0e8";roundedRect(ctx,tableX,y,tableW,52,14);ctx.font="700 21px Arial";ctx.fillStyle="#18202d";ctx.fillText("İZİNLİ / RAPORLU PERSONEL",tableX+24,y+33);y+=52;
    input.absences.forEach(absence=>{ctx.fillStyle="#ffffff";ctx.strokeStyle="#d9e0e8";roundedRect(ctx,tableX+18,y+8,tableW-36,48,10);ctx.font="700 18px Arial";ctx.fillStyle="#18202d";ctx.fillText(absence.fullName,tableX+36,y+39);const label=absence.status==="leave"?"İZİNLİ":"RAPORLU";ctx.font="700 16px Arial";ctx.fillStyle="#596273";ctx.textAlign="right";ctx.fillText(label,tableX+tableW-36,y+39);ctx.textAlign="left";y+=58;});
  }
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("PNG oluşturulamadı.")),"image/png",1));
}
