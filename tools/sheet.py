# sheet.py out cols a.png b.png ... : several pictures on one sheet
import sys; from PIL import Image
o,c=sys.argv[1],int(sys.argv[2]); I=[Image.open('shots/'+f).convert('RGB') for f in sys.argv[3:]]; w=1800//c; I=[i.resize((w,int(i.height*w/i.width))) for i in I]; h=I[0].height; S=Image.new('RGB',(w*c,h*((len(I)+c-1)//c)))
for k,i in enumerate(I): S.paste(i,(k%c*w,k//c*h))
S.save('shots/'+o)
