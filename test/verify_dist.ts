
import { Audit } from '../dist/index';




class NextRequest {
    public url: string;
    public method: string;
    public headers: Map<string, string>;
    constructor(url: string, method: string) {
        this.url = url;
        this.method = method;
        this.headers = new Map();
    }
}






import fs from 'fs';
import path from 'path';

const dummyConfigPath = path.resolve(process.cwd(), 'audit.conf.js');

class TestController {

    @Audit()
    async deleteUser(req: any) { 
        console.log('  -> Controller: deleteUser called');
        return { success: true, deletedId: 101, name: 'Deleted User' };
    }

    @Audit()
    async createPost(req: any) {
        console.log('  -> Controller: createPost called');
        
        return { status: 201, json: () => ({ id: 202, title: 'New Post' }) };
        
        
    }
}

async function runTest() {
    
    fs.writeFileSync(dummyConfigPath, `
        module.exports = {
            database: { url: 'mysql://mock:3306/db' },
            debug: true,
            testMode: true
        };
    `);
    console.log('Created dummy audit.conf.js');

    try {
        const controller = new TestController();

        console.log('\n--- Test 1: DELETE ---');
        const req1 = new NextRequest('http://api.test/users/101', 'DELETE');
        
        await controller.deleteUser(req1);

        console.log('\n--- Test 2: POST ---');
        const req2 = new NextRequest('http://api.test/posts', 'POST');
        
        await controller.createPost(req2);

        console.log('\n--- Test 3: PATCH ---');
        const req3 = new NextRequest('http://api.test/users/101', 'PATCH');
        
        await controller.createPost(req3); 

    } catch (e) {
        console.error('Test Failed:', e);
    } finally {
        
        if (fs.existsSync(dummyConfigPath)) {
            fs.unlinkSync(dummyConfigPath);
            console.log('Removed dummy audit.conf.js');
        }
    }
}

runTest();
