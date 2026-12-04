var SourceHelper=Function.extend(Function, function () {
	var _=this(SourceHelper);
	SourceHelper=_[SourceHelper];

	function SourceHelper() {
		_['base'].apply(this, arguments);
	}

	SourceHelper.Read=async function (url) {
		let response=await fetch(url);
		if (false===response.ok) {
			ThrowHelper.Throw(`Unable to read source: HTTP ${response.status}`);
		}
		return response.text();
	};

	SourceHelper.Parse=async function (url) {
		let prefix='data:text/javascript;base64,';
		let source;
		if (true===url.startsWith(prefix)) {
			let bytes=Uint8Array.from(atob(url.slice(prefix.length)), (char) => char.charCodeAt(0));
			source=new TextDecoder().decode(bytes);
		}
		else {
			let response=await fetch(url);
			if (false===response.ok) {
				ThrowHelper.Throw(`Unable to read compiled source: HTTP ${response.status}`);
			}
			source=await response.text();
		}
		let markers=[...source.matchAll(/^\/\/ virtual:([^\r\n]+)\r?\n/gm)];
		if (0===markers.length) {
			return new Map([['bundle', new Blob([source], {type:'text/javascript'})]]);
		}
		let files=new Map();
		markers.forEach((marker, index) => {
			let start=marker.index+marker[0].length;
			let end=index+1<markers.length?markers[index+1].index:source.length;
			let name=marker[1].trim();
			let part=source.slice(start, end).replace(/^\/\/ virtual-export:default [^\r\n]+\r?\n/, '');
			files.set(name, new Blob([files.get(name)??'', part], {type:'text/javascript'}));
		});
		return files;
	};
});
