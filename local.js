const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const Exercise = require('./models/exercise');
const { exerciseCatalogList } = require('./seeds/exerciseCatalogData');

const directory = path.join(process.env.LOCALAPPDATA, 'FitnessBuddy', 'mongo');
const executable = path.join(process.env.ProgramFiles, 'MongoDB', 'Server', '7.0', 'bin', 'mongod.exe');
const uri = 'mongodb://127.0.0.1:27028/fitnessbuddy_local?directConnection=true';
process.env.DATABASE_PASSWORD = uri;
process.env.FITNESS_LOCAL = '1';
process.env.PORT = '3000';

async function start() {
    fs.mkdirSync(directory, { recursive: true });
    const server = spawn(executable, [
        '--dbpath', directory, '--bind_ip', '127.0.0.1', '--port', '27028',
        '--logpath', path.join(directory, 'mongo.log'), '--logappend'
    ], { windowsHide: true });
    server.on('error', error => {
        console.error(error.message);
        process.exit(1);
    });
    server.on('exit', code => {
        if (code) console.error('MongoDB stopped. Check', path.join(directory, 'mongo.log'));
        process.exit(code || 0);
    });
    console.log('Starting local MongoDB in', directory);
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
    if (!await Exercise.exists({})) {
        await Exercise.insertMany(exerciseCatalogList);
        console.log('Loaded', exerciseCatalogList.length, 'sample exercises');
    }
    require('./app');
}

start().catch(error => {
    console.error(error.message);
    process.exit(1);
});
