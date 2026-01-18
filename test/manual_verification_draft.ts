import { Audit } from '../src/index';

class MockNextRequest {
    public url: string;
    public method: string;
    public headers: Map<string, string>;
    constructor(url: string, method: string) {
        this.url = url;
        this.method = method;
        this.headers = new Map();
    }
}


jest.mock('../src/config', () => ({
    loadConfig: () => ({
        database: {}, 
        debug: true
    })
}));


jest.mock('../src/lib/mysql', () => ({
    saveAuditLog: async (entry: any) => {
        console.log('MOCK DB SAVE:', JSON.stringify(entry, null, 2));
    }
}));


class TestController {
    @Audit()
    async deleteUser(req: any) {
        console.log('Executing deleteUser...');
        return { success: true, deletedId: 123, name: 'John Doe' };
    }

    @Audit()
    async createPost(req: any) {
        return new Response(JSON.stringify({ id: 999, title: 'New Post' }), { status: 201 });
    }
}

async function runTest() {
    const controller = new TestController();

    console.log('--- Test 1: DELETE ---');
    const req1 = new MockNextRequest('http://localhost:3000/api/users/123', 'DELETE');
    
    await controller.deleteUser(req1);

    console.log('\n--- Test 2: POST (Response object) ---');
    const req2 = new MockNextRequest('http://localhost:3000/api/posts', 'POST');
    
    await controller.createPost(req2);
}




