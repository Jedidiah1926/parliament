// Standalone start state for the Steam demo, read through HemiPresets.
(function () {
    const data = window.HEMI_PRESET_DATA ||= {};
    for (const en of [false, true]) {
        const names = en
            ? ['Labour', 'Greens', 'Civic Alliance', 'Reform', 'National Union', 'Regional Alliance']
            : ['노동당', '녹색당', '시민연합', '개혁당', '국민연합', '지역연대'];
        const spectrum = en
            ? ['Social democracy', 'Ecology', 'Liberalism', 'Centrism', 'Conservatism', 'Regionalism']
            : ['사회민주주의', '생태주의', '자유주의', '중도주의', '보수주의', '지역주의'];
        const colors = ['#e95565', '#4cb874', '#538ded', '#eda53e', '#815bd4', '#21a8b4'];
        const seats = [84, 29, 38, 47, 81, 21];
        data['builtin:no-majority' + (en ? '@en' : '')] = {
            meta: { app: 'HEMICYCLE', version: '1.3', dataLang: en ? 'en' : 'kr' },
            config: {
                systemType: 'unicameral', houseTotal: 300, govType: 'parliamentary',
                nationName: en ? 'Republic of Arven' : '아르벤 공화국',
                nationDateMode: 'progressive', nationDateYear: '2026', nationDateMonth: '3', nationDateDay: '1'
            },
            parliament: {
                ideologies: [...spectrum.map((name,i) => ({ id:101+i, name })),
                    { id:9999, name:en ? 'Independent' : '무소속' }],
                parties: names.map((name,i) => ({
                    id:i+1, name, color:colors[i], ideologyId:101+i,
                    inHouse:true, seatsHouse:seats[i], inSenate:false, seatsSenate:0, isRuling:false
                })),
                coalitions: []
            }
        };
    }
})();
