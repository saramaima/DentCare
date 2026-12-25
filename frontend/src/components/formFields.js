export const options = (values) => values.map((value) => [value,value]);
export const appointmentStatuses = ['CONFIRMED','IN_PROGRESS','COMPLETED','CANCELLED','NO_SHOW'];
export const activeFilter = { name:'isActive',label:'Active',options:[['','All'],['true','Active'],['false','Inactive']] };
export const dates = [
  { name:'fromDate',label:'From date',type:'date' },
  { name:'toDate',label:'To date',type:'date' },
];
export const name = { name:'fullName',label:'Full name',required:true,min:3,max:100 };
export const email = { name:'email',label:'Email',required:true,type:'email',max:255 };
export const password = { name:'password',label:'Password',required:true,type:'password',min:8 };
export const phone = { name:'phone',label:'Phone',type:'tel',max:20 };
export const patientFields = [name,email,password,{ ...phone,required:true },
  { name:'dateOfBirth',label:'Date of birth',type:'date',required:true }, { name:'gender',label:'Gender',required:true,options:[['MALE','Male'],['FEMALE','Female']] }, { name:'address',label:'Address',max:255 }];
export const doctorFields = [name,email,password,{...phone,required:true},
  { name:'specialization',label:'Specialization',max:100,required:true },
  { name:'licenseNumber',label:'License number',max:50,required:true },
  { name:'experienceYears',label:'Experience (years)',type:'number',required:true,minValue:0,maxValue:70,step:1,number:true },
  { name:'bio',label:'Biography',multiline:true }];
export const serviceFields = [
  { name:'name',label:'Service',min:2,max:100,required:true },
  { name:'description',label:'Description',multiline:true },
  { name:'price',label:'Price',type:'number',required:true,minValue:0 },
  { name:'durationMinutes',label:'Duration (minutes)',type:'number',number:true,required:true,minValue:5,maxValue:480,step:1 },
];
