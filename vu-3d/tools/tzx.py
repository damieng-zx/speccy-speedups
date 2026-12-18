import sys,struct,os
def blocks(path):
    d=open(path,'rb').read(); i=10; out=[]
    while i<len(d):
        t=d[i]; i+=1
        if t==0x10: n=struct.unpack_from('<H',d,i+2)[0]; out.append(d[i+4:i+4+n]); i+=4+n
        elif t==0x11: n=d[i+15]|d[i+16]<<8|d[i+17]<<16; out.append(d[i+18:i+18+n]); i+=18+n
        elif t==0x14: n=d[i+7]|d[i+8]<<8|d[i+9]<<16; out.append(d[i+10:i+10+n]); i+=10+n
        elif t==0x12: i+=4
        elif t==0x13: i+=1+2*d[i]
        elif t==0x20: i+=2
        elif t==0x21: i+=1+d[i]
        elif t==0x22: pass
        elif t==0x30: i+=1+d[i]
        elif t==0x32: i+=2+struct.unpack_from('<H',d,i)[0]
        elif t==0x5a: i+=9
        else: raise Exception('blk %x'%t)
    return out
src,dst=sys.argv[1],sys.argv[2]; os.makedirs(dst,exist_ok=True)
hdr=None
for k,b in enumerate(blocks(src)):
    if b[0]==0 and len(b)==19:
        hdr=b; typ=b[1]; name=b[2:12].decode('latin1'); ln,p1,p2=struct.unpack_from('<HHH',b,12)
        print(f'#{k} header type={typ} name={name!r} len={ln} p1={p1} p2={p2}')
    else:
        print(f'#{k} data flag={b[0]} len={len(b)-2}')
        open(os.path.join(dst,f'blk{k:02d}.bin'),'wb').write(b[1:-1])
