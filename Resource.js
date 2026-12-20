import './Function.extend.js';

var Resource=Function.extend(Object, function () {
	var _=this(Resource);
	Resource=_[Resource];

	function Resource(name, url, value) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_name=name;
		$this.m_url=url;
		$this.m_value=value;
	}

	_['public'].GetName=function () {
		return _(this).m_name;
	};

	_['public'].GetValue=function () {
		return _(this).m_value;
	};

	_['public'].SetValue=function (value) {
		_(this).m_value=value;
	};

	_['public'].GetUrl=function () {
		return _(this).m_url;
	};

	_['public'].IsLoaded=function () {
		return undefined!==_(this).m_value;
	};

	_['public'].Dispose=function () {
		let $this=_(this);
		($this.m_element)?.remove();
		$this.m_element=null;
		$this.m_value=undefined;
	};

	_['protected'].LoadElementAsync=function (tagName, url, append) {
		return new Promise((resolve, reject) => {
			if ('undefined'===typeof document) {
				reject(new Error('External resources require a browser environment'));
				return;
			}
			let element=document.createElement(tagName);
			let complete=(error) => {
				clearTimeout(timeout);
				element.onload=null;
				element.onerror=null;
				if (null!==error) {
					element.remove();
					reject(error);
					return;
				}
				_(this).m_element=element;
				resolve(element);
			};
			let timeout=setTimeout(() => complete(new Error('External resource initialization timed out')), 15000);
			element.onload=() => complete(null);
			element.onerror=() => complete(new Error('Failed to load external resource: '+url));
			element.src=url;
			if (true===append) {
				((document.head??document.body)??document.documentElement).appendChild(element);
			}
		});
	};

	_['protected'].m_name=null;
	_['protected'].m_url=null;
	_['protected'].m_value=undefined;
	_['protected'].m_element=null;

	var Module=Function.extend(Resource, function () {
		var _=this(Module);
		Module=_[Module];

		function Module(name, url, value) {
			_['base'].apply(this, arguments);
		}

		Module.CreateAsync=async function (name, url) {
			let resource=new Module(name, url);
			await resource.LoadAsync();
			(Module.Default).Register(resource);
			return resource;
		};

		_['public'].GetSource=function () {
			return _(this).m_source;
		};

		_['public'].SetSource=function (source) {
			_(this).m_source=source;
		};

		_['public'].Dispose=function () {
			this.SetSource(null);
			(Resource.prototype.Dispose).call(this);
		};

		_['public'].LoadAsync=async function () {
			let name=this.GetName();
			let url=this.GetUrl();
			let previous=globalThis[name];
			let response=await fetch(url);
			if (false===response.ok) {
				throw new Error('Failed to fetch external module: '+url+' (HTTP '+response.status+')');
			}
			this.SetSource(new Blob([await response.text()], {type: 'text/javascript'}));
			let objectUrl=URL.createObjectURL(this.GetSource());
			try {
				await _(this).LoadElementAsync('script', objectUrl, true);
				let value=globalThis[name];
				if ((undefined===value)||(value===previous)) {
					throw new Error('Module type was not defined: '+name);
				}
				await (value.InitializeAsync)?.();
				this.SetValue(value);
			}
			finally {
				URL.revokeObjectURL(objectUrl);
			}
		};

		_['public'].Register=function (resource) {
			(_(this).m_instances).push(resource);
		};

		_['public'].GetInstances=function () {
			return (_(this).m_instances).slice();
		};

		_['public'].GetInstance=function (name) {
			let instances=_(this).m_instances;
			return (instances.findLast((entry) => entry.GetName()===name?true===entry.IsLoaded():false))??(instances.findLast((entry) => entry.GetName()===name));
		};

		_['public'].AddSource=function (name, source) {
			let resource=new Module(name);
			resource.SetSource(source);
			this.Register(resource);
			return resource;
		};

		_['public'].Remove=function (resource) {
			if (false===(resource instanceof Module)) {
				resource=this.GetInstance(resource);
			}
			let instances=_(this).m_instances;
			let index=instances.indexOf(resource);
			if (0<=index) {
				instances.splice(index, 1);
			}
		};

		_['public'].ReadAsync=async function (name) {
			let resource=name instanceof Module?name:this.GetInstance(name);
			if (undefined===resource) {
				throw new Error('Module source not found: '+name);
			}
			let source=resource.GetSource();
			if ((undefined===source)||(null===source)) {
				let response=await fetch(resource.GetUrl());
				if (false===response.ok) {
					throw new Error('Failed to fetch module source: '+name);
				}
				source=await response.blob();
				resource.SetSource(source);
			}
			return source.text();
		};

		_['protected'].m_source=null;
		_['private'].m_instances=null;
		Module.Default=new Module('Resource', import.meta.url, Resource);
		_(Module.Default).m_instances=[Module.Default];
	});

	var Picture=Function.extend(Resource, function () {
		var _=this(Picture);
		Picture=_[Picture];

		function Picture(name, url) {
			_['base'].apply(this, arguments);
		}

		Picture.CreateAsync=async function (name, url) {
			let resource=new Picture(name, url);
			let element=await _(resource).LoadElementAsync('img', url, false);
			if ('undefined'!==typeof element.decode) {
				await element.decode();
			}
			if (0===element.naturalWidth) {
				throw new Error('Failed to decode external picture');
			}
			resource.SetValue(element);
			return resource;
		};
	});

	var Binary=Function.extend(Resource, function () {
		var _=this(Binary);
		Binary=_[Binary];

		function Binary(name, url, value) {
			_['base'].apply(this, arguments);
		}

		Binary.CreateAsync=async function (name, url) {
			let resource=new Binary(name, url);
			await resource.LoadAsync();
			return resource;
		};

		_['public'].GetSource=function () {
			return _(this).m_source;
		};

		_['public'].SetSource=function (source) {
			_(this).m_source=source;
		};

		_['public'].Dispose=function () {
			this.SetSource(null);
			(Resource.prototype.Dispose).call(this);
		};

		_['public'].LoadAsync=async function () {
			let url=this.GetUrl();
			let response=await fetch(url);
			if (false===response.ok) {
				throw new Error('Failed to fetch external resource: '+url+' (HTTP '+response.status+')');
			}
			let source=await response.blob();
			this.SetSource(source);
			this.SetValue(await source.arrayBuffer());
		};

		_['protected'].m_source=null;
	});

	Resource.Module=Module;
	Resource.Picture=Picture;
	Resource.Binary=Binary;
});

export { Resource };
