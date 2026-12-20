
const workoutAPI = async function(){
    // /exercises/exercise/{id}
        const url = `https://exercisedb.p.rapidapi.com/exercises?limit=10`;
        const options = {
            method: 'GET',
            headers: {
                'X-RapidAPI-Key': process.env.EXERCISEDB_API_KEY,
                'X-RapidAPI-Host': 'exercisedb.p.rapidapi.com'
            }
        };
        
        try {
            const response = await fetch(url, options);
            const result = await response.json();
            return result;
        } catch (error) {
            console.error(error);
        }
     }