export const telefono='56961996576'
export const correo='teomusicrecords@gmail.com'
export const plazo={'0':'Horario por coordinar','24':'En 24 horas','72':'En 3 días','168':'En 1 semana'}
export const precio=n=>'$'+Number(n).toLocaleString('es-CL')
export const zona='America/Santiago'
export const tarde=(date=new Date())=>Number(new Intl.DateTimeFormat('es-CL',{timeZone:zona,hour:'2-digit',hourCycle:'h23'}).format(date))>=16
export const fecha=date=>new Intl.DateTimeFormat('es-CL',{timeZone:zona,dateStyle:'medium',timeStyle:'short'}).format(date)
export const whatsapp=texto=>'https://wa.me/'+telefono+'?text='+encodeURIComponent(texto)
