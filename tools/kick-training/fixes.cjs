// fixes.json (optional, local): what is special about a song. {} when there is none
const fs=require('fs'),f=__dirname+'/fixes.json';module.exports=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{};
